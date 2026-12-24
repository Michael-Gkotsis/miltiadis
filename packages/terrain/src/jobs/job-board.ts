/**
 * The job board: 64 slots in the shared memory from which workers take chunks of work (M2 plan 3.5, 4.14).
 *
 * @remarks
 * Owns: every transition of a slot: posting, claiming a chunk, closing, moving to the next phase, ending
 * and freeing.
 * Does not own: what a chunk computes (`worker-loop.ts` calls it); promises and queues (`scheduler.ts`).
 * Runs in: terrain workers, the thread of the scheduler, the simulation worker, Node.
 *
 * THREAD: all transitions of a running job go through one word, `claim`, by compare and exchange:
 *
 * | Bits | Meaning |
 * |---|---|
 * | 0 to 17 | The next chunk of the phase; once closed, how many were claimed |
 * | 18, 19 | The phase |
 * | 20 | Closed: cancelled or failed, no further chunk is given |
 * | 21 | Ended |
 * | 22 to 31 | The use of the slot, counted up each time a job is posted |
 *
 * INVARIANT: a worker reads the fields of a slot, then exchanges the word it read before them. Success
 * means that nothing changed in between, so the fields belong to the chunk it got, even when the slot was
 * freed and used again meanwhile. A slot ends only when every claimed chunk is done.
 *
 * DETERMINISM: a chunk writes its results to a fixed place, so who runs it and in which order never shows.
 */
import { InvariantError } from '@miltiadis/domain';
import { HEADER, JOB_SLOT, PARTS } from '@miltiadis/domain/layout';
import type { WasmMemory } from '../kernels/wasm-types.ts';
import { i32At, u8At } from '../memory/views.ts';

/** How urgent a job is; a lower number goes first. Only one worker at a time runs background chunks. */
export const JOB_CLASS = { interactive: 0, simulation: 1, background: 2 } as const;

/** The states of a slot. */
export const JOB_STATE = {
  free: 0,
  filling: 1,
  ready: 2,
  running: 3,
  done: 4,
  cancelled: 5,
  failed: 6,
} as const;

/** The stream of jobs that nothing supersedes. */
export const NO_STREAM = 0;

const CHUNK_BITS = 18;
/** Most chunks of a phase. */
const MAX_CHUNKS = (1 << CHUNK_BITS) - 1;
/** Most chunks of the last phase, whose completion is shown one by one. */
const MAX_LAST_CHUNKS = 128;
const CLOSED = 1 << 20;
const ENDED = 1 << 21;
const USE = 1 << 22;

const chunkOf = (claim: number): number => claim & MAX_CHUNKS;
const phaseOf = (claim: number): number => (claim >>> CHUNK_BITS) & 3;
const useOf = (claim: number): number => claim >>> 22;

const WORDS = JOB_SLOT.BYTES / 4;
const at = {
  state: JOB_SLOT.state / 4,
  jobId: JOB_SLOT.jobId / 4,
  epoch: JOB_SLOT.epoch / 4,
  seq: JOB_SLOT.seq / 4,
  paramsOffset: JOB_SLOT.paramsOffset / 4,
  phaseCount: JOB_SLOT.phaseCount / 4,
  chunkCount: JOB_SLOT.chunkCount / 4,
  claim: JOB_SLOT.claim / 4,
  doneChunks: JOB_SLOT.doneChunks / 4,
  status: JOB_SLOT.status / 4,
  doneMask: JOB_SLOT.doneMask / 4,
} as const;
const CONTROL = { workers: 0, stop: 1, background: 2 } as const;

/** A job to post. */
export interface JobSpec {
  /** Number of its kind, 0 to 255. */
  readonly kind: number;
  readonly class: keyof typeof JOB_CLASS;
  /** 1 to 31: a later job of the same stream cancels this one. `NO_STREAM` stands alone. */
  readonly stream: number;
  readonly flags?: number;
  /** Chunks of each phase, 1 to 4 phases. A phase starts when the one before it is complete. */
  readonly chunks: readonly number[];
  /** Writes the parameters, at most 8 KiB, at this byte offset. It must not throw. */
  readonly writeParams?: (offset: number) => void;
}

/** One use of a slot. */
export interface JobRef {
  readonly slot: number;
  readonly use: number;
  readonly jobId: number;
}

/** What a chunk needs to know of its job. */
export interface JobView extends JobRef {
  readonly kind: number;
  readonly flags: number;
  readonly paramsOffset: number;
}

/** A chunk that a worker has claimed. */
export interface Chunk {
  readonly job: JobView;
  readonly phase: number;
  readonly chunk: number;
  /** Chunks of the phase. */
  readonly count: number;
  readonly isLastPhase: boolean;
  readonly isBackground: boolean;
}

/** How a job ended. */
export interface JobOutcome {
  readonly state: 'done' | 'cancelled' | 'failed';
  /** The first status other than 0 that a chunk gave. */
  readonly status: number;
}

/** The job board of one memory, as one thread uses it. */
export class JobBoard {
  /** Rows of `JOB_SLOT`. */
  readonly #slots: Int32Array;
  readonly #bytes: Uint8Array;
  readonly #epochs: Int32Array;
  readonly #control: Int32Array;
  readonly #wake: Int32Array;

  /** The board in `memory`. */
  constructor(memory: WasmMemory) {
    const { jobSlots, cancelEpochs, poolControl, header } = PARTS;
    this.#slots = i32At(memory, jobSlots.offset, jobSlots.count * WORDS);
    this.#bytes = u8At(memory, jobSlots.offset, jobSlots.count * JOB_SLOT.BYTES);
    this.#epochs = i32At(memory, cancelEpochs.offset, cancelEpochs.count);
    this.#control = i32At(memory, poolControl.offset, poolControl.count);
    this.#wake = i32At(memory, header.offset + HEADER.wakeSeq, 1);
  }

  /**
   * Puts a job on the board, or gives undefined when all slots are in use.
   *
   * @remarks
   * A job of a stream cancels the earlier ones of it.
   *
   * @throws InvariantError `jobs.spec` for a phase without chunks or with too many, or a stream that does
   * not exist.
   */
  post(spec: JobSpec): JobRef | undefined {
    const { chunks, stream } = spec;
    const isSound =
      chunks.length >= 1 &&
      chunks.length <= 4 &&
      chunks.every((count) => count >= 1 && count <= MAX_CHUNKS) &&
      (chunks.at(-1) ?? 0) <= MAX_LAST_CHUNKS &&
      stream >= 0 &&
      stream < this.#epochs.length;
    if (!isSound) throw new InvariantError('jobs.spec');
    const slots = this.#slots;
    let slot = 0;
    // THREAD: any thread may post; whoever makes a free slot `filling` owns it until it is ready.
    while (
      Atomics.compareExchange(slots, slot * WORDS + at.state, JOB_STATE.free, JOB_STATE.filling) !==
      JOB_STATE.free
    ) {
      slot += 1;
      if (slot === PARTS.jobSlots.count) return undefined;
    }
    const row = slot * WORDS;
    const use = (useOf(Atomics.load(slots, row + at.claim)) + 1) & 0x3ff;
    // THREAD: no chunk can be taken while the fields change, also not in a slot that was never used.
    Atomics.store(slots, row + at.claim, use * USE + ENDED);
    const seq = Atomics.add(this.#wake, 0, 1);
    const paramsOffset = PARTS.jobParams.offset + (slot * PARTS.jobParams.count) / 64;
    spec.writeParams?.(paramsOffset);
    this.#bytes.set(
      [spec.kind, JOB_CLASS[spec.class], stream, spec.flags ?? 0],
      slot * JOB_SLOT.BYTES + JOB_SLOT.kind,
    );
    slots[row + at.jobId] = seq;
    slots[row + at.seq] = seq;
    slots[row + at.paramsOffset] = paramsOffset;
    slots[row + at.phaseCount] = chunks.length;
    slots.fill(0, row + at.chunkCount, row + at.chunkCount + 4);
    slots.set(chunks, row + at.chunkCount);
    slots[row + at.doneChunks] = 0;
    slots[row + at.status] = 0;
    slots.fill(0, row + at.doneMask, row + at.doneMask + 4);
    slots[row + at.epoch] = stream === NO_STREAM ? 0 : Atomics.add(this.#epochs, stream, 1) + 1;
    Atomics.store(slots, row + at.state, JOB_STATE.ready);
    // THREAD: the last write; from here on workers may take chunks.
    Atomics.store(slots, row + at.claim, use * USE);
    this.wakeAll();
    return { slot, use, jobId: seq };
  }

  /** Claims the next chunk of the most urgent job, or undefined when there is none to take. */
  claim(): Chunk | undefined {
    const slots = this.#slots;
    for (;;) {
      let best = -1;
      let bestClaim = 0;
      let bestClass = 3;
      let bestSeq = 0;
      for (let slot = 0; slot < PARTS.jobSlots.count; slot += 1) {
        const row = slot * WORDS;
        const state = Atomics.load(slots, row + at.state);
        if (state !== JOB_STATE.ready && state !== JOB_STATE.running) continue;
        const claim = Atomics.load(slots, row + at.claim);
        if ((claim & (CLOSED | ENDED)) !== 0) continue;
        if (chunkOf(claim) >= (slots[row + at.chunkCount + phaseOf(claim)] ?? 0)) continue;
        const urgency = this.#byte(slot, JOB_SLOT.priority);
        const seq = slots[row + at.seq] ?? 0;
        if (urgency > bestClass) continue;
        // Counted in 32 bits that wrap, so two numbers are compared by their difference.
        if (urgency === bestClass && ((seq - bestSeq) | 0) >= 0) continue;
        if (
          urgency === JOB_CLASS.background &&
          Atomics.load(this.#control, CONTROL.background) !== 0
        ) {
          continue;
        }
        best = slot;
        bestClaim = claim;
        bestClass = urgency;
        bestSeq = seq;
      }
      if (best < 0) return undefined;
      const chunk = this.#take(best, bestClaim);
      if (chunk !== undefined) return chunk;
    }
  }

  /** Tries to take the chunk that `claim` names. */
  #take(slot: number, claim: number): Chunk | undefined {
    const slots = this.#slots;
    const row = slot * WORDS;
    const phase = phaseOf(claim);
    const isBackground = this.#byte(slot, JOB_SLOT.priority) === JOB_CLASS.background;
    const found: Chunk = {
      job: {
        slot,
        use: useOf(claim),
        jobId: (slots[row + at.jobId] ?? 0) >>> 0,
        kind: this.#byte(slot, JOB_SLOT.kind),
        flags: this.#byte(slot, JOB_SLOT.flags),
        paramsOffset: slots[row + at.paramsOffset] ?? 0,
      },
      phase,
      chunk: chunkOf(claim),
      count: slots[row + at.chunkCount + phase] ?? 0,
      isLastPhase: phase + 1 === slots[row + at.phaseCount],
      isBackground,
    };
    if (isBackground && Atomics.compareExchange(this.#control, CONTROL.background, 0, 1) !== 0) {
      return undefined;
    }
    if (Atomics.compareExchange(slots, row + at.claim, claim, claim + 1) !== claim) {
      if (isBackground) this.#endBackground();
      return undefined;
    }
    // The job cannot end while this chunk is not done, so the slot is still ours to mark.
    Atomics.compareExchange(slots, row + at.state, JOB_STATE.ready, JOB_STATE.running);
    return found;
  }

  /**
   * Says that a claimed chunk is done.
   *
   * @param status - What the kernel returned; any other than 0 closes the job as failed.
   * @returns Whether the job is over: the caller then cleans up and calls `finish`, and nobody else does.
   */
  complete(
    { job, phase, chunk, count, isLastPhase, isBackground }: Chunk,
    status: number,
  ): boolean {
    const slots = this.#slots;
    const row = job.slot * WORDS;
    if (status !== 0) {
      Atomics.compareExchange(slots, row + at.status, 0, status);
      this.close(job);
    } else if (isLastPhase) {
      Atomics.or(slots, row + at.doneMask + (chunk >>> 5), 1 << (chunk & 31));
    }
    const done = Atomics.add(slots, row + at.doneChunks, 1) + 1;
    // THREAD: from here the job may end and its slot be used again; the use in `claim` tells.
    if (isBackground) this.#endBackground();
    for (;;) {
      const claim = Atomics.load(slots, row + at.claim);
      if (useOf(claim) !== job.use || phaseOf(claim) !== phase || (claim & ENDED) !== 0)
        return false;
      if ((claim & CLOSED) !== 0) {
        return done === chunkOf(claim) && this.#end(row, claim);
      }
      if (done !== count) return false;
      if (isLastPhase) {
        if (this.#end(row, claim)) return true;
        continue; // closed at this moment
      }
      Atomics.store(slots, row + at.doneChunks, 0);
      const next = job.use * USE + ((phase + 1) << CHUNK_BITS);
      if (Atomics.compareExchange(slots, row + at.claim, claim, next | 0) === claim) {
        this.wakeAll();
        return false;
      }
      // Only closing can have come between, and with the count set back nobody else ends the job.
      return this.#end(row, Atomics.load(slots, row + at.claim));
    }
  }

  /** Makes sure that no further chunk of a job is given out. Any thread may call it. */
  close({ slot, use }: JobRef): void {
    const slots = this.#slots;
    const index = slot * WORDS + at.claim;
    for (;;) {
      const claim = Atomics.load(slots, index);
      if (useOf(claim) !== use || (claim & (CLOSED | ENDED)) !== 0) return;
      if (Atomics.compareExchange(slots, index, claim, claim | CLOSED) === claim) return;
    }
  }

  /**
   * Closes the jobs whose stream has moved on, and ends one closed job that no worker works on.
   *
   * @returns That job: the caller cleans up and calls `finish`.
   */
  sweep(): JobView | undefined {
    const slots = this.#slots;
    for (let slot = 0; slot < PARTS.jobSlots.count; slot += 1) {
      const row = slot * WORDS;
      const state = Atomics.load(slots, row + at.state);
      if (state !== JOB_STATE.ready && state !== JOB_STATE.running) continue;
      let claim = Atomics.load(slots, row + at.claim);
      if ((claim & ENDED) !== 0) continue;
      const stream = this.#byte(slot, JOB_SLOT.stream);
      const isStale =
        stream !== NO_STREAM && Atomics.load(this.#epochs, stream) !== slots[row + at.epoch];
      const job: JobView = {
        slot,
        use: useOf(claim),
        jobId: (slots[row + at.jobId] ?? 0) >>> 0,
        kind: this.#byte(slot, JOB_SLOT.kind),
        flags: this.#byte(slot, JOB_SLOT.flags),
        paramsOffset: slots[row + at.paramsOffset] ?? 0,
      };
      if (isStale && (claim & CLOSED) === 0) {
        if (Atomics.compareExchange(slots, row + at.claim, claim, claim | CLOSED) !== claim)
          continue;
        claim |= CLOSED;
      }
      if ((claim & CLOSED) === 0) continue;
      const isIdle = Atomics.load(slots, row + at.doneChunks) === chunkOf(claim);
      if (isIdle && this.#end(row, claim)) return job;
    }
    return undefined;
  }

  /** Publishes the outcome of a job that `complete` or `sweep` handed to the caller. */
  finish({ slot }: JobRef): void {
    const slots = this.#slots;
    const row = slot * WORDS;
    const isClosed = (Atomics.load(slots, row + at.claim) & CLOSED) !== 0;
    const hasFailed = Atomics.load(slots, row + at.status) !== 0;
    const state = hasFailed ? JOB_STATE.failed : isClosed ? JOB_STATE.cancelled : JOB_STATE.done;
    Atomics.store(slots, row + at.state, state);
    Atomics.notify(slots, row + at.state);
  }

  /** Whether the job of `ref` is over, and how. */
  outcome({ slot }: JobRef): JobOutcome | undefined {
    const row = slot * WORDS;
    const status = Atomics.load(this.#slots, row + at.status) >>> 0;
    switch (Atomics.load(this.#slots, row + at.state)) {
      case JOB_STATE.done:
        return { state: 'done', status };
      case JOB_STATE.cancelled:
        return { state: 'cancelled', status };
      case JOB_STATE.failed:
        return { state: 'failed', status };
      default:
        return undefined;
    }
  }

  /** Whether the stream of the job has moved on since it was posted. */
  isSuperseded({ slot }: JobRef): boolean {
    const stream = this.#byte(slot, JOB_SLOT.stream);
    const epoch = this.#slots[slot * WORDS + at.epoch];
    return stream !== NO_STREAM && Atomics.load(this.#epochs, stream) !== epoch;
  }

  /** Done chunks and all chunks of the phase that runs, and which chunks of the last phase are done. */
  progress({ slot }: JobRef): { phase: number; done: number; count: number; mask: Int32Array } {
    const row = slot * WORDS;
    const phase = phaseOf(Atomics.load(this.#slots, row + at.claim));
    return {
      phase,
      done: Atomics.load(this.#slots, row + at.doneChunks),
      count: this.#slots[row + at.chunkCount + phase] ?? 0,
      mask: this.#slots.slice(row + at.doneMask, row + at.doneMask + 4),
    };
  }

  /** Gives the slot of an ended job back. Only the thread that posted it. */
  free({ slot }: JobRef): void {
    Atomics.store(this.#slots, slot * WORDS + at.state, JOB_STATE.free);
    this.wakeAll();
  }

  /** Cancels every job of a stream. */
  cancelStream(stream: number): void {
    Atomics.add(this.#epochs, stream, 1);
    this.wakeAll();
  }

  /** How many workers may take chunks; heeded at the next chunk. */
  setWorkers(count: number): void {
    Atomics.store(this.#control, CONTROL.workers, count);
    this.wakeAll();
  }

  /** Whether the worker with this number may take chunks. */
  mayWork(worker: number): boolean {
    return worker < Atomics.load(this.#control, CONTROL.workers);
  }

  /** Tells all workers to end after their chunk. */
  stop(): void {
    Atomics.store(this.#control, CONTROL.stop, 1);
    this.wakeAll();
  }

  /** Whether the workers shall end. */
  isStopped(): boolean {
    return Atomics.load(this.#control, CONTROL.stop) !== 0;
  }

  /** Wakes every worker that sleeps, and keeps one that is about to from doing so. */
  wakeAll(): void {
    Atomics.add(this.#wake, 0, 1);
    Atomics.notify(this.#wake, 0);
  }

  /** The word that changes with every wake: read it before looking for work, and sleep on that value. */
  get wakeWord(): { readonly words: Int32Array; readonly index: number } {
    return { words: this.#wake, index: 0 };
  }

  /** The word that changes when the job ends. */
  stateWord({ slot }: JobRef): { readonly words: Int32Array; readonly index: number } {
    return { words: this.#slots, index: slot * WORDS + at.state };
  }

  #byte(slot: number, field: number): number {
    return this.#bytes[slot * JOB_SLOT.BYTES + field] ?? 0;
  }

  /** Ends the job if nothing changed since `claim` was read. */
  #end(row: number, claim: number): boolean {
    if ((claim & ENDED) !== 0) return false;
    const index = row + at.claim;
    return Atomics.compareExchange(this.#slots, index, claim, claim | ENDED) === claim;
  }

  #endBackground(): void {
    Atomics.store(this.#control, CONTROL.background, 0);
    // Another worker may have passed over a background job meanwhile.
    this.wakeAll();
  }
}
