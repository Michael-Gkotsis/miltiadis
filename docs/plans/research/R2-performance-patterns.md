# R2: High-performance implementation patterns

Research for the per-milestone technical plans. Written 9 December 2026. It goes one level below `build-plan/03-performance.md`: that file sets budgets and architecture; this file gives the implementation patterns that meet them. Patterns have ids (`PERF-FLY-02`, `PERF-MEM-05`) so the milestone plans can cite them.

## 0. How to read this file

**Evidence labels.**

- **[F]** Fact read today from a primary source (listed in section 15).
- **[P]** Probe: a throwaway script I ran today on a 4-core cloud VM, Node 22.23.5 (V8 12.4). Same class of evidence as the probes in `03-performance.md`. Not a measurement of this product, of Electron 45 or of the owner's hardware. Ratios are more trustworthy than absolute numbers.
- **[A]** My arithmetic, shown.
- **[E]** Estimate or engineering judgement, to be confirmed by benchmark.
- **[U]** From prior knowledge; I could not re-check it against a primary source today.

**Versions verified today against the npm registry** [F]: maplibre-gl 6.21.0, pmtiles 4.5.0, react 19.3.1, babel-plugin-react-compiler 1.0.0, zod 4.6.7, tinybench 6.2.5, vitest 5.1.2, typescript 7.0.2, electron 45.7.0, vite 8.4.2, electron-vite 6.0.0, bitecs 0.4.0, koota 0.6.6, miniplex 2.0.0, @lastolivegames/becsy 0.16.1, flatbush 4.9.0, kdbush 4.1.0, rbush 4.0.1, comlink 4.4.2, @tanstack/react-virtual 3.14.33 (virtual-core 3.19.18), react-window 2.5.5, react-virtuoso 4.18.24, @glideapps/glide-data-grid 6.0.3, zustand 5.1.0, jotai 3.1.0, valtio 2.3.2, deck.gl 9.4.2, hash-wasm 4.13.0, xxhash-wasm 1.1.0, @noble/hashes 2.5.0, fflate 0.8.4, assemblyscript 0.28.21, piscina 5.4.0, tinypool 2.2.0, geotiff 3.0.5.

**Each pattern states:** the pattern, where it applies (package and milestone), the expected effect, pitfalls, and how to verify it.

**Restated target.** The owner has since fixed the target machine at 4 to 6 cores and 8 GB RAM (project memory, decision of 9 December 2026). `03-performance.md` still assumes 8 cores and 16 GB. Section 13 lists what that changes. The two tables below are used throughout.

Thread budget [E]. `navigator.hardwareConcurrency` reports logical cores, so a 4-core machine may report 4 or 8.

| Thread | 4 cores | 6 cores | Note |
|---|---|---|---|
| Renderer main (React, MapLibre draw) | 1 | 1 | Must never wait |
| GPU process, compositor | about 1 | about 1 | Not ours, but real |
| MapLibre worker | 1 | 1 | Default worker count is 1 on Chromium [F: `worker_pool.ts`] |
| Sim worker | 1 | 1 | Idle in planning screens |
| Terrain workers | 1 to 2 | 3 | `clamp(logical - 3, 1, 4)` instead of "cores minus 3, at least 2" |
| Symbology worker | on demand | on demand | Spawn on first use, terminate after idle |
| Batch workers (utility process) | 3 | 5 | Physical cores minus 1; the renderer's workers are idle during a batch |

Memory budget on 8 GB [E], to be replaced by the M0 probe.

| Item | Budget |
|---|---|
| Operating system and other programs | 2.5 to 3.0 GB, outside our control |
| Electron main, GPU and idle utility processes | 0.4 GB |
| Renderer heap (React, MapLibre, scenario) | 0.4 GB |
| MapLibre tiles and GPU textures | 0.4 GB |
| Terrain cache (one shared arena) | 1.0 to 1.2 GB, not 2.5 GB |
| Overlays, icon atlas, track ring, snapshots | 0.3 GB |
| Worker isolates (4 to 5) | 0.2 GB |
| Batch process while running | 0.5 GB |
| **App total** | **about 3.3 GB**, leaving 1.5 GB or more free |

**The ten patterns with the most effect** [E], in order: check fewer sight lines (PERF-SPA-03, 04, 05); allocate nothing inside a tick (PERF-DOD-05); publish ticks through three shared slots and interpolate in the shader (PERF-MEM-02, PERF-REN-02); materialise terrain windows and compare slopes in integers (PERF-TER-02, 03); type ids into compiled tables (PERF-FLY-01); keep text out of icon keys (PERF-FLY-02); exact operation counters as gates (PERF-MSR-03); range-dependent resolution for long viewsheds (PERF-TER-07); warm batch workers reset by image over shared read-only terrain (PERF-BAT-03, 04); a code cache for `app://` (PERF-BLD-02).

**Patterns by milestone.**

| Milestone | Patterns to apply |
|---|---|
| M0 | MEM-01, MEM-12, BLD-01, BLD-02, BLD-04, MSR-01, MSR-02, MSR-09, UI-01, UI-04, IO-07 |
| M1 | REN-01, REN-02 (benchmark both), REN-12, MSR-04, FLY-06 |
| M2 | TER-01 to TER-09, FLY-07, WASM-02, WASM-03, MEM-07, MEM-08, MEM-09, IO-03, IO-04, REN-10, MSR-03, MSR-07, BLD-05 |
| M3 | FLY-01 to FLY-05, FLY-08, REN-03 to REN-07, UI-02, UI-05, IO-08, IO-09, IO-10 |
| M4 | UI-05, UI-06, UI-07, SPA-06 |
| M5 | TER-10 to TER-14, FLY-05 |
| M7 | DOD-01 to DOD-10, MEM-02, MEM-03, MEM-11, REN-06, UI-03 |
| M8 | SPA-01 to SPA-05, MEM-04, MEM-05, IO-01, IO-02, IO-05, IO-06, DOD-05 gate |
| M9 | MEM-04, MEM-10, UI-03, UI-07, BLD-08 |
| M12 | IO-02 (scrub), UI-05 (inspector), IO-06 |
| M13 | BAT-01 to BAT-08, UI-08 |
| M14 | BLD-07, BLD-08, every MSR gate re-run |

---

## 1. Flyweight (PERF-FLY)

Flyweight splits an object into intrinsic state (shared, immutable, stored once) and extrinsic state (per instance, small). In a data-oriented engine the two halves become: a row of typed-array columns per entity (extrinsic), holding a small integer that indexes a shared table (intrinsic). The integer is the flyweight reference.

### PERF-FLY-01 Type id into a compiled table

**Pattern.** At scenario load, compile entity types and capability rows into typed-array columns indexed by a dense `typeId`. An entity row stores `typeId: Uint16` and nothing else about its type.

```ts
// domain: compiled once at scenario load, immutable afterwards
interface EntityTypeTable {
  readonly count: number;
  readonly maxSpeedMmPerS: Int32Array;  // [typeId]
  readonly eyeHeightCm: Uint16Array;
  readonly sensorRangeM: Uint16Array;
  readonly moveClass: Uint8Array;       // index into the cost tables (PERF-FLY-05)
  readonly iconSlot: Uint16Array;       // atlas slot of the base icon (PERF-FLY-02)
}
// sim hot loop
const v = types.maxSpeedMmPerS[typeId[e]];
```

**Where.** `domain` (schemas, compiler), `sim` (reader). Schema at M3, compiled form at M7 and M8. **Effect.** 1,000 entities of about 20 types share 20 rows; per-entity cost is 2 bytes. A lookup is two indexed loads with no property access and no hidden-class check. The compiled table's canonical bytes are also the natural input to the assumption hash (M3). **Pitfalls.** Hidden mutation: a model that "temporarily" edits a table changes every entity and breaks determinism. Compile into fresh arrays, expose `readonly` types, and in debug builds hash the tables at tick boundaries. Do not put per-entity overrides in the table; an override is extrinsic state and gets its own column. **Verify.** A heap snapshot after loading F-1000 shows zero per-entity JS objects in the sim worker. The table hash is unchanged after 9,000 ticks.

### PERF-FLY-02 Flyweight factory with a canonical key (icons)

**Pattern.** `symbology` exposes `getIconSlot(key)`. The key is a canonical form of "symbol code plus the modifiers that change pixels". The factory returns an atlas slot, rasterising on first request. **Canonicalise before lookup:** fixed field order, defaults filled in, and every modifier that does not alter the icon removed. Text modifiers (unique designation, date-time group, free text) must not be in the key; draw them as labels (PERF-REN-05). **Where.** `symbology`, M3; multipoint graphics cache at M4 uses the same idea with key = code, geometry hash, zoom band (already in the plan). **Effect.** With text out of the key, 1,000 entities need tens of distinct icons, not 1,000 [E]. One atlas of 256 slots (16.8 MB, as `03-performance.md` computes) is then ample. **Pitfalls.** Key explosion: any per-unit value in the key (designation, strength as a number, heading) makes every icon unique and turns the atlas into a leak. Add a counter for distinct keys and warn above a threshold. Pack the key into an integer or a short interned string; do not build it by JSON. **Verify.** Log distinct keys for F-1000 and F-company; assert below 256. Benchmark `getIconSlot` hit path: target under 100 ns [E].

### PERF-FLY-03 Atlas slots: pinning, eviction, generations

**Pattern.** Each slot has a pin count (in use by a visible instance list), a last-used frame, and a generation. Evict least recently used unpinned slots only between frames. A slot handle is `(slot, generation)`; a stale handle draws a placeholder and requests the icon again. **Where.** `symbology` and `app:widgets/map-canvas`, M3. **Pitfalls.** Evicting during instance building gives one frame of wrong icons. Eviction that depends on timing must never feed back into the sim. **Verify.** A test with 300 distinct keys in a 256-slot atlas: no wrong icon in any captured frame, slot reuse count as expected.

### PERF-FLY-04 Interned descriptors for events, names and strings

**Pattern.** The log stores `eventTypeId: Uint16`. A descriptor table (id, name, field layout, i18n key, severity) is written once in the file header, which makes the file self-describing. Entity names, unit designations and i18n keys are interned to integer ids at load; engines pass ids only. The UI resolves id to descriptor to translated string at draw time. **Where.** `domain` (descriptor schema), `sim` (writer), `app:widgets/event-inspector`; M8, M9, M12. **Effect.** A fixed binary record of 24 bytes against about 90 bytes of JSON; writing 1,000 records took 5 microseconds against 270 for `JSON.stringify` [P]. **Pitfalls.** Intern tables that only grow are leaks; scope them to a scenario and drop them on close. Ids must be assigned in a deterministic order (schema order, never insertion order from a `Map` filled by asynchronous code). **Verify.** Golden test: the same run writes identical descriptor tables on every runtime.

### PERF-FLY-05 Shared lookup tables: movement cost, formations

**Pattern.** Movement cost is one `Uint16Array` per movement class, indexed by `(landCover << 6) | (slopeBand << 2) | groundState`. With 256 x 16 x 4 entries that is 32 KB per class [A], small enough to stay in the L1/L2 cache. Formation templates are `Int16Array` offset pairs per slot, shared by every unit using that formation. **Where.** `domain` tables, `terrain` cost derivation (M5), `sim` movement (M7, M8). **Effect.** Deriving a cost tile is one table load per cell (PERF-TER-14). **Pitfalls.** Table edits (the capability editor, M3) must produce a new table object and a new revision number, so caches keyed by revision invalidate. Typed arrays cannot be frozen with `Object.freeze`; rely on types plus the debug hash. **Verify.** Property test: editing a table changes the revision and the derived-tile cache key.

### PERF-FLY-06 Style objects and formatters

**Pattern.** One MapLibre layer per symbol class with data-driven expressions (`['get', 'icon']`), not one layer per unit type. React props that are objects (style, options) are module constants. `Intl.NumberFormat` and `Intl.DateTimeFormat` instances are cached per locale and option set; constructing one per table cell is a known hot spot [U]. **Where.** `app` only (engines never call `Intl`), from M1. **Verify.** React Profiler shows no re-render caused by a new-but-equal prop object; a grid scroll trace shows no `Intl` constructor.

### PERF-FLY-07 Tile metadata and constant tiles

**Pattern.** Per-tile metadata lives in columns (`base: Int32Array`, `min`, `max`, `encoding: Uint8Array`, `slot: Int32Array`, `state: Uint8Array`). A tile whose cells are all equal (sea, no-data, flat water) is stored as a flag plus one value and maps to a shared constant slot; it occupies no cache space. **Where.** `terrain` grid store, M2; builder in `tools`. **Effect.** Coastal packs (common in Greece) save cache in proportion to their sea area [E]. Per-tile min and max give a free coarse level for PERF-TER-05. **Pitfalls.** The shared slot must be read-only; a patch import (M2) that touches a constant tile must first materialise it.

### PERF-FLY-08 Glyphs and labels

**Pattern.** Let MapLibre's local-font glyph cache serve map labels (already planned for M1). For unit labels in a custom layer, rasterise each distinct label string once into a label atlas keyed by `(text, style)`; designations change rarely. **Where.** `symbology`, `app:widgets/map-canvas`, M3. **Pitfall.** Do not key by entity id; two units with the same text share a strip.

---

## 2. Data-oriented design in TypeScript (PERF-DOD)

### PERF-DOD-01 Structure of arrays on typed arrays

**Pattern.** Hot state is columns of typed arrays over one buffer, as `03-performance.md` decides. **Effect, measured** [P]: updating position from velocity,

| Layout | 1,000 entities | 1,000,000 entities |
|---|---|---|
| Int32 columns (SoA) | 0.95 ns per entity | 2.4 ns |
| Array of same-shape objects | 2.6 ns | 13.5 ns |
| Same objects, heap order shuffled | 2.7 ns | 38.9 ns |
| Objects with 6 different shapes | 25 ns | 34 ns |

At 1,000 entities everything fits in cache, so the gain from layout alone is about 2.7 times; the larger risks are shape pollution (26 times) and allocation (PERF-DOD-05). At terrain scale the gain is 5 to 16 times. **Where.** `sim` (M7, M8), `terrain` (M2). **Pitfalls.** Wrapping columns in per-entity accessor objects ("entity views") brings the objects back; use free functions over an index. **Verify.** A tinybench case per system in `tools/bench`, reporting ns per entity.

### PERF-DOD-02 Stable shapes and monomorphic call sites

**Pattern.** V8 specialises a property access or call site on the hidden classes it has seen. Keep each hot site to one shape: initialise every field in the constructor in one order, never `delete`, never add fields later, never pass differently shaped objects through one function [F: V8 "Fast properties"]. Sites that see more than about four shapes fall back to a generic path [U for JavaScript; F for V8's WebAssembly call feedback, which records up to four targets]. **Where.** All engine code; most at risk is the model registry (M8, M10), where every module is a different object. **How.** Dispatch by batch, not per entity: the kernel loops over modules, and each module loops over its own entity list. A per-entity `model.apply(e)` call through a registry is the megamorphic pattern to avoid. Where a per-entity choice is needed, `switch` on an integer id. **Verify.** `--trace-deopt` in the engine benchmarks (PERF-MSR-07); the 6-shape row above is what a miss costs.

### PERF-DOD-03 Element kinds

**Pattern.** A plain array has an element kind (small integers, doubles, generic; packed or holey). Transitions go one way, from specific to generic, and never back [F: V8 "Elements kinds"]. So: never create holes (`new Array(n)` then fill is holey; build with `push` or use a typed array), never mix integers, doubles and objects in one array, and never read past the end (it forces a prototype-chain lookup) [F]. **Where.** Any plain array left in engine code: scratch lists, queues. Prefer typed arrays, which have none of these states. **Verify.** In a debug test with `--allow-natives-syntax`, `%DebugPrint` or `%HasHoleyElements` on the few remaining plain arrays.

### PERF-DOD-04 Keep numbers in exact integer ranges

**Pattern.** State is int32 (millimetres, binary angles). Use `| 0`, `>>> 0` and `Math.imul` so V8 keeps values as 32-bit integers. Where a product exceeds 32 bits, rely on the fact that doubles represent every integer up to 2^53 exactly, so `+`, `-`, `*` on integers are exact and identical on every engine as long as the result stays under 2^53. A squared distance over a 20 km pack in millimetres is at most 8 x 10^14 [A], which is safe. `Math.imul` and `Math.clz32` are exact integer functions and belong on the allow-list; `BigInt` allocates and stays out of hot loops. **Where.** `domain` deterministic math (M2), `sim`. **Pitfall.** A value that becomes fractional once (a division) can silently change a field or array to doubles. A V8 post shows the cost of numbers that cannot stay small integers: fixing one such case gave 2.5 times on a benchmark [F: "mutable heap numbers"]. **Verify.** Property tests with extreme coordinates; a lint rule for `/` in `sim` state updates unless wrapped by an integer-division helper.

### PERF-DOD-05 No allocation inside a tick or kernel

**Pattern.** Results go to preallocated out-buffers; scratch space is per worker and reused. In hot loops avoid object and array literals, closures, spread, destructuring of fresh objects, iterator protocol (`for...of` over non-arrays, `entries()`), `map`, `filter`, and string building. **Effect** [P]: producing 250,000 pair results per tick as small objects cost 3.47 ms per tick and caused 146 scavenges over 200 ticks; writing into an out-parameter cost 0.80 ms with zero collections. **Where.** `sim` tick (M7 onwards), `terrain` kernels (M2, M5). **Pitfalls.** Escape analysis removes some allocations, so a loop can be clean in a microbenchmark and allocate in the product; measure the real tick. **Verify.** In Node, a `PerformanceObserver` on `gc` entries around 1,000 steady-state ticks: the gate is zero collections. Also `--trace-gc` and `--heap-prof` (PERF-MSR-08).

### PERF-DOD-06 Arenas and pools

**Pattern.** A bump arena per tick for variable-length scratch (candidate pair lists, sight-line batches): an `Int32Array` and a cursor reset at the tick's end. A free list threaded through a typed array for long-lived variable sets (scheduled effects, command delay queue). Pool JS objects only on the UI side, where an API demands objects. **Where.** `sim` (M8), `terrain` worker scratch (M2). **Pitfalls.** An arena that overflows must fail loudly in tests and grow only between ticks, in a deterministic way (the capacity must not alter results). **Verify.** High-water-mark counters exported per run; a test at F-1000-dense.

### PERF-DOD-07 Generational handles for entity ids

**Pattern.** Scenario ids come from a counter (M3) and are stable in files. Inside a run, an entity is a dense index plus a generation.

```ts
const INDEX_BITS = 20, INDEX_MASK = (1 << INDEX_BITS) - 1;
const makeHandle = (i: number, gen: number): number => ((gen << INDEX_BITS) | i) >>> 0;
const isAlive = (h: number): boolean => generation[h & INDEX_MASK] === (h >>> INDEX_BITS);
```

**Where.** `sim` (M7, M8); the UI keeps handles for selection and the inspector (M9). **Effect.** A stale reference (a selected unit that was removed, an event pointing at a reused slot) is detected with one compare. **Pitfalls.** Slot reuse order must be deterministic: a last-in, first-out free list, never a `Set`. If entities are never removed during a run (casualties stay as rows with a status), skip reuse and keep only the dense index; that is simpler and probably right for this product [E].

### PERF-DOD-08 Bitsets

**Pattern.** Flags per entity and pair matrices as `Uint32Array` bitsets. A 500 x 500 visibility matrix is 31 KB per direction [A]. Iterate set bits with `b & -b` and `Math.clz32`. **Where.** `sim` visibility and perception (M8), side filter (M9), closed set in route search (M5). **Verify.** Unit tests against a naive boolean array.

### PERF-DOD-09 Sparse sets, with a determinism warning

**Pattern.** For subsets that change often (moving entities, entities with a pending effect), a dense list plus a sparse index gives constant-time add and remove and tight iteration. **Pitfall, important here.** Removal by swapping the last element changes iteration order, and order can reach results (for example, which of two units claims a cell). Either iterate in entity-index order using a bitset, or keep the dense list sorted, or prove the consumer is order-independent with the entity-renumbering property test already planned for M8. **Where.** `sim`, M8.

### PERF-DOD-10 Entity-component library, or hand-rolled

**What exists** [F: npm, READMEs]. bitECS 0.4.0: minimal, lets you bring your own component stores (plain arrays or typed arrays), "thread friendly", includes serialisation. koota 0.6.6: trait-based, queries over archetypes, React bindings. miniplex 2.0.0: object entities. becsy 0.16.1: multithreading design, still 0.x. **Archetype versus sparse set.** Archetype stores keep one table per component combination: fastest iteration, costly when an entity gains or loses a component. Sparse-set stores keep one set per component: cheap add and remove, queries intersect sets [U]. **Recommendation: hand-roll.** Reasons: (1) entities here have a nearly fixed column set, so query machinery buys little; (2) determinism needs control of iteration order and id reuse, which a library defines for you; (3) the snapshot is one copy of one buffer, and the layout must be shared with a possible WebAssembly kernel (PERF-WASM-03); (4) 1,000 entities is small. A fixed-capacity column store generated from one schema table is about 300 lines [E]. Borrow the ideas, not the dependency. **Verify.** Optional one-day spike at M7: the movement system on bitECS against the hand-rolled store on F-1000; adopt only if it is not slower and passes the digest matrix.

---

## 3. Shared memory and workers (PERF-MEM)

### PERF-MEM-01 One layout descriptor for every thread

**Pattern.** A single schema (name, element type, count, byte offset) generates the views in every thread and, later, the offsets for a WebAssembly kernel. The buffer starts with magic, layout version and a schema hash; a thread that sees a different hash refuses to attach. Allocate at full capacity. **Where.** `sim` and `terrain` (M2, M7), `app:shared/worker-client`. **Pitfalls.** Growable shared buffers exist (`new SharedArrayBuffer(n, { maxByteLength })`, Chrome 111, Node 20 [F: MDN data]) but views over them track length at run time, and growth must be coordinated across threads; fixed capacity avoids both. **Verify.** A test that attaches with a wrong schema hash fails.

### PERF-MEM-02 Publishing ticks: three slots and a sequence number

`03-performance.md` says "write a back buffer and flip an index". With interpolation between the last two ticks, two buffers are not enough: after a flip, the writer's next target is a buffer the reader still needs (see section 13, C4). Use three slots.

```ts
// hdr[LATEST] = sequence number of the newest complete tick; slot = seq % 3
// Writer (sim worker), once per tick:
writeColumns(slots[(seq + 1) % 3]);        // plain stores
Atomics.store(hdr, LATEST, ++seq);         // publish

// Reader (render thread), once per animation frame:
function readPair(out: FramePair): void {
  for (;;) {
    const a = Atomics.load(hdr, LATEST);
    if (a === out.seq || a < 1) return;     // nothing new
    out.prev.set(slots[(a - 1) % 3].xyh);   // about 12 KB each
    out.curr.set(slots[a % 3].xyh);
    if (Atomics.load(hdr, LATEST) === a) { out.seq = a; return; }
    // the writer published during the copy and may be reusing the prev slot: retry
  }
}
```

**Effect.** No message and no lock per tick. A consistent copy of 8 KB took 0.33 microseconds [P], so a retry is rare and cheap. **Where.** `app:shared/worker-client` and `app:widgets/map-canvas`, M7. **Pitfalls.** Read the tick's wall-clock publish time and speed factor from the same header inside the same check. **Verify.** A stress test with the writer at maximum rate and a reader asserting that each copied slot carries one tick number in every row (write the tick into a spare column in test builds).

### PERF-MEM-03 What is safe without locks in JavaScript

**Rules.** (1) Plain reads and writes on shared typed arrays are allowed and cannot crash, but a reader may see a mix of old and new values across elements. (2) Only `Atomics` operations give ordering guarantees. (3) Therefore: one writer per region; control words (sequence numbers, head, tail, state) through `Atomics`; bulk data through plain access, validated by a sequence check (a seqlock) or made immutable before publication. **Cost** [P]: summing a million elements cost 1.9 ns per element with plain reads and 9.7 ns with `Atomics.load`. Use `Atomics` for a handful of words per tick, never per cell. **Where.** Every shared structure; state the single writer in a comment at the layout definition. **Verify.** Review checklist item; stress tests as in PERF-MEM-02.

### PERF-MEM-04 Single-writer ring for commands and UI events

```ts
// hdr[HEAD] is written only by the reader, hdr[TAIL] only by the writer. CAP is a power of two.
function push(rec: Int32Array): boolean {               // writer thread only
  const tail = Atomics.load(hdr, TAIL), head = Atomics.load(hdr, HEAD);
  if (((tail - head) | 0) >= CAP) return false;         // full: apply back-pressure
  data.set(rec, (tail & MASK) * REC_WORDS);
  Atomics.store(hdr, TAIL, (tail + 1) | 0);
  Atomics.notify(hdr, TAIL, 1);                         // wakes a waiting worker; harmless otherwise
  return true;
}
function drain(visit: (d: Int32Array, off: number) => void): void {  // reader thread only
  let head = Atomics.load(hdr, HEAD); const tail = Atomics.load(hdr, TAIL);
  while (head !== tail) { visit(data, (head & MASK) * REC_WORDS); head = (head + 1) | 0; }
  Atomics.store(hdr, HEAD, head);
}
```

**Where.** Commands from UI to sim and per-frame event summaries from sim to UI (M9). **Back-pressure.** Two classes. Display-only events (for the inspector's live tail) may be dropped with a "dropped n" counter when the ring is full. Log records are never dropped: they go through the chunk path (PERF-IO-05), and if that path is saturated the sim clock slows, which matches the approved rule that the clock slows under load. **Verify.** A test that floods the ring and checks the counter, and that the run digest is unchanged by flooding.

### PERF-MEM-05 Waking and waiting

**Facts.** `Atomics.wait` blocks and is allowed only in workers. `Atomics.waitAsync` returns a promise and works on the main thread (Chrome 90, Node 16) [F]. `Atomics.pause` hints a spin loop (Chrome 133, Node 24) [F]. **Cost** [P]: a request and reply through `Atomics.wait` and `notify` took 26 microseconds; a tiny `postMessage` round trip 46; a message carrying 1,000 entity objects 2,185. **Pattern.** Workers sleep in `Atomics.wait` on a control word with a timeout. The main thread never waits: it polls shared headers once per animation frame, which is the only moment it can use new data. **Pitfall.** A worker blocked in `Atomics.wait` does not process `postMessage`. Send every control signal (pause, cancel, shutdown) through the control word, or use a bounded timeout. **Where.** `app:shared/worker-client`, sim and terrain workers, M2 and M7.

### PERF-MEM-06 Transfer, do not copy; never clone objects per tick

**Cost** [P]: `structuredClone` of 1,000 entity objects 601 microseconds; a 48 KB typed array 22. A 64 MB buffer round trip: copied 173 ms, transferred 0.2 ms. **Pattern.** Bulk one-off data moves by transfer (`ArrayBuffer`, `ImageBitmap`, `MessagePort`): rendered icons, viewshed rasters, log chunks. Per-tick data is never posted at all. **Pitfall.** Between processes (renderer to main, main to utility) there is no shared memory and a transfer is a copy through the IPC channel; keep such chunks 64 KB or larger to amortise the fixed cost [E]. **Where.** All worker clients; `symbology` (M3), log writer (M8, M9).

### PERF-MEM-07 Control plane by messages, data plane by memory

**Pattern.** Two channels per worker. The control plane is a small typed message protocol (start, stop, configure, load pack): a discriminated union with an integer `op`, a request id and a promise map; about 100 lines, no dependency. The data plane is shared memory (PERF-MEM-02, 04). **Comlink** (4.4.2) wraps `postMessage` in proxies; each call is a structured clone, a promise and a hop, so at least the 46 microseconds above. That is fine for a few calls per second and wrong per entity or per tick. A hand-written port also keeps the same interface usable in Node, which DR-1 needs. **Where.** `app:shared/worker-client`, M2. **Verify.** Count messages per second in a 60x run: the target is under 10 [E].

### PERF-MEM-08 Pool sizing on 4 to 6 cores

See the thread table in section 0. **Rules.** (1) Size from `hardwareConcurrency` at start, then confirm with the M0 probe, which should record a scaling curve for 1 to N workers and pick the knee. (2) Leave one logical core for the main thread and one for the GPU process during interaction. (3) Start workers lazily and stop idle ones; each isolate costs memory (tens of MB with engine code loaded [E]). (4) The sim worker and the terrain pool compete in dense scenarios; the sim's sight-line batches go to the terrain pool, so the pool is the only place that needs a priority rule (PERF-MEM-09). **Verify.** Frame-time p95 while a viewshed runs on every terrain worker must stay under 16.7 ms.

### PERF-MEM-09 Scheduling, priority and cancellation in the terrain pool

**Pattern.** Three classes: interactive (a drag), simulation (sight-line batches for the current tick), background (precompute, exposure maps). Work is cut into chunks of a few milliseconds (a viewshed sector, 4,096 sight lines). Between chunks a worker reads a shared `cancelEpoch` word; a job stamped with an older epoch stops. Drags are "latest wins": each new pointer position bumps the epoch, and results carry their epoch so stale ones are dropped on arrival. **Determinism.** Chunk boundaries and result slots are fixed by index (as section 5 of `03-performance.md` requires); priority changes only when a chunk runs, never what it computes. **Where.** `app:shared/worker-client`, `terrain`, M2. **Verify.** During a 2 km viewshed, a new drag position produces a first preview within 100 ms.

### PERF-MEM-10 Yielding on the main thread

**Facts.** `scheduler.postTask` (Chrome 94) offers `user-blocking`, `user-visible` and `background` priorities; `scheduler.yield()` (Chrome 129) yields and resumes ahead of other queued tasks [F: MDN]. Neither exists in Node. **Pattern.** Any main-thread loop that can exceed a few milliseconds (scenario load, building the order of battle tree, CSV import) yields every 5 ms through a helper in `app:shared/lib`; non-urgent work (thumbnail generation) uses `background`. **Where.** `app`, from M3. **Verify.** No long task over 50 ms in a trace of scenario open.

### PERF-MEM-11 Fixed tick in the worker, interpolation on the frame

**Pattern.** The sim worker runs a fixed tick; it paces itself by sleeping in `Atomics.wait` with a timeout until the next tick is due, which doubles as an interruptible sleep for commands. It does not use timers (minimum delays and throttling in hidden windows make them unreliable [U]) and has no need of `requestAnimationFrame`. The render thread computes `alpha = (now - publishTime) / tickWallDuration`, clamped to 0..1, and draws between the two published ticks; it never extrapolates. When several ticks arrive within one frame (60x), it simply shows the newest pair. **Where.** `sim` clock (M7), `app:features/control-time` (M9). **Pitfalls.** With `backgroundThrottling` at its default (`true`) animation frames stop when the window is hidden [F: Electron docs]; the sim must not depend on them. **Verify.** A test that hides the window for 10 s at 10x and checks the tick count advanced as expected.

### PERF-MEM-12 Processes and their limits

**Facts.** Electron enables V8 pointer compression (since Electron 14), which limits the V8 heap to 4 GB; `ArrayBuffer`s are counted separately but have their own limits [F: Electron "V8 memory cage"]. V8's sandbox reserves 1 TB of address space and caps a buffer at 32 GB by design [F: V8 "sandbox" post]; Chromium applies lower caps that have changed over time (a 2023 survey lists a 2 GiB allocator limit and renderer limits that scale with RAM [F: textslashplain, last updated November 2023]). The real ceiling in Electron 45 must be measured, as M0 plans. A shared buffer is counted once per process however many workers map it. A utility process is a Node environment and can start `worker_threads`, each with optional `resourceLimits` on heap size [F: Node docs]. **Pattern.** Renderer: one terrain arena of 256 MB blocks (as planned), sized by the 8 GB table. Batch: one utility process with its own smaller arena (PERF-BAT-04). **Verify.** M0 probe: largest single buffer, largest total, behaviour at the limit (exception, not crash).

---

## 4. WebAssembly (PERF-WASM)

Status, verified today [F: webassembly.org feature table]: fixed-width SIMD is standard (Chrome 91, Node 16.4). Threads are at phase 4 and shipped (Chrome 74, Node 16.4). Memory64 is now standard (Chrome 133, Node 24.0). Multiple memories are standard (Chrome 120, Node 22). Relaxed SIMD is standard (Chrome 114, Node 21) and remains excluded here because its results may differ by hardware. All of these are present in Electron 45 and in both Node lines of the digest matrix.

### PERF-WASM-01 When it beats tuned TypeScript

**Evidence.** The Chrome team's own write-up says JavaScript and WebAssembly "can achieve the same peak performance"; the gain is predictability, because JavaScript reaches peak only while it stays on the optimised path [F: "Replacing a hot path..."]. Published comparisons disagree widely, from WebAssembly losing by 25 % when calls cross the boundary often [F: one 2026 case study, weak methodology] to large SIMD wins on image kernels [U]. **Reading for this product** [E]:

| Kernel | Likely gain over tuned TypeScript | Why |
|---|---|---|
| Point sight line | 1.0 to 1.3 times | Sequential, early exit, already integer |
| Viewshed (R2 by sectors) | 1.2 to 2 times, more with SIMD across rays | Regular, data-parallel, memory-bound |
| A* | 1.0 to 1.3 times | Pointer chasing and a heap; memory-latency bound |
| Cost tile derivation | 2 to 4 times with SIMD | Pure table lookups over bytes |
| Sim tick at 1,000 entities | about 1.0 | Small data; time goes to sight lines |

So the plan's adoption bar (1.5 times, bit-identical) will probably be met only by the viewshed and tile derivation. That is consistent with DR-14; it means the WebAssembly evaluations at M2 and M8 should be short. **Verify.** The M2 procedure in `03-performance.md`, unchanged.

### PERF-WASM-02 Cross the boundary once per batch

**Pattern.** A kernel call takes byte offsets and counts and processes a whole batch: `losBatch(pairsPtr, n, outPtr)`, `viewshedSector(paramsPtr, outPtr)`. Never one call per sample, per cell or per pair, and never strings or objects. **Why.** A call from optimised JavaScript into WebAssembly is cheap but not free, and it blocks inlining across the boundary; conversions and copies are where measured losses come from [F: case study above; U for call cost in current V8]. **Design consequence now.** Give the TypeScript kernels the same batch signature from M2, over the same offsets. Then a swap is a one-line change and the TypeScript version remains the oracle.

### PERF-WASM-03 What "arena ready for WebAssembly" means (PA-8)

A checklist the M2 code must satisfy:

1. Kernel inputs and outputs live in buffers obtained from one factory, which today returns `new SharedArrayBuffer(n)` and can later return `new WebAssembly.Memory({ initial, maximum, shared: true }).buffer`.
2. Everything a kernel touches is addressed by byte offset and length inside that buffer. No JS object references, no per-tile `ArrayBuffer`s.
3. Fixed-width little-endian layouts, each block aligned to 8 bytes.
4. Allocation state (slot table, bump cursors) is stored inside the buffer as integers, so either language can allocate.
5. Capacity is reserved at start. A WebAssembly memory can grow but never shrink, and after growth JavaScript must re-create its views. `Memory.toResizableBuffer()` exists only from Chrome 144 and Node 26 [F: MDN data], so Node 24 cannot rely on it. Do not grow.
6. The total stays under 4 GB (a 32-bit memory's limit [F]); the 8 GB budget keeps it near 1.2 GB anyway.
7. Kernels import nothing: no `Math`, no callbacks.

**Pitfalls.** One module instance per worker over the same shared memory needs disjoint scratch regions per worker; reserve them in the layout. Multiple memories would allow terrain and entity state to be separate, but toolchain support is uneven [U]; plan for one memory. Electron's `wasmTrapHandlers` fuse (default on) lets V8 use guard pages instead of explicit bounds checks; leave it on, since turning it off "incurs a significant runtime cost" [F: Electron fuses]. **Verify.** A test builds the arena on a `WebAssembly.Memory` and runs the TypeScript kernels over it with identical digests. This proves readiness with no WebAssembly code written.

### PERF-WASM-04 Threads without a threading runtime

**Pattern.** Our own worker pool is the thread model. Compile the module once (`WebAssembly.compileStreaming` from `app://`, served as `application/wasm`), post the compiled `WebAssembly.Module` to each worker, and instantiate there against the shared memory. Avoid toolchain thread runtimes (pthreads emulation, thread-pool crates); they add their own workers and start-up cost [U]. **Where.** `terrain`, only if adopted.

### PERF-WASM-05 SIMD on integers

**Pattern.** The terrain layers are uint16 and uint8, so SIMD work can stay in integer lanes (`i16x8`, `i8x16`), where there is no rounding to reason about. That keeps the bit-identical rule cheap to meet. Floating-point SIMD (non-relaxed) is deterministic except for NaN bit patterns [U]; the plan already bans NaN from hashed state. **Memory64** stays excluded for speed, as `03-performance.md` says; nothing here needs more than 4 GB.

### PERF-WASM-06 Toolchain and floating-point determinism

**Options** [U unless marked]. Rust (`wasm32-unknown-unknown`, `no_std`, no binding generator for kernels) and C or Zig through LLVM give full control of memory and export plain functions. AssemblyScript (0.28.21 [F]) reads like TypeScript but is a different language with its own runtime; for kernels it would use the stub runtime and manual memory, at which point its familiarity advantage is small. **Determinism.** Core WebAssembly arithmetic (`+ - * /`, `sqrt`) is IEEE 754 and fully specified; there is no fused multiply-add outside relaxed SIMD, so a compiler cannot contract operations behind your back. Transcendental functions are compiled into the module, so they are the same code everywhere. WebAssembly is therefore a stronger determinism base than JavaScript's `Math`, not a weaker one. With integer kernels the question mostly disappears. **Recommendation.** Decide at the adoption step, as planned; if forced today, Rust without a binding generator [E].

### PERF-WASM-07 Start-up and tiers

V8 compiles WebAssembly with a baseline compiler first and optimises hot functions later, so there is still a short warm-up, though no shape-based de-optimisation of the kind JavaScript has. Since Chrome 137, V8 also applies speculative inlining with de-optimisation to WebAssembly, mainly benefiting garbage-collected languages [F: V8 blog]. **Pattern.** Instantiate at worker start and run one small warm-up batch before the first timed call. Benchmark first-call and steady-state separately.

---

## 5. Raster and terrain kernels (PERF-TER)

### PERF-TER-01 Tile cache: slots, pins, a shared page table

**Pattern.** Per layer, an arena of equal-size slots (512 x 512 x 2 bytes for elevation, x 1 byte for the others). A shared page table (`Int32Array`, one entry per tile per level) maps a tile to a slot or to a state (absent, loading, constant). A worker claims a load with `Atomics.compareExchange` on the entry, so two workers never load the same tile. Eviction uses a clock hand over per-slot reference bits (cheaper than a strict least-recently-used list and needs no lock [U]); it skips pinned slots. The cap is in bytes. **Pins and determinism.** A kernel pins the tiles of its bounding window before it starts and unpins after. The sim pins its operating window for the whole run, so a cache miss can never change a result. Display paths may fall back to a coarser pyramid level on a miss and mark the output as preview; engine paths must wait instead. **Where.** `terrain`, M2. **Verify.** The planned property test (cache size does not change output), plus a cache-thrash benchmark at a cap of 64 tiles.

### PERF-TER-02 Window materialisation

**Pattern.** Before a viewshed or a corridor search, copy the needed window out of the tile slots into one contiguous scratch raster (row copies with `TypedArray.set`). The kernel then indexes `window[y * w + x]` with no tile lookup in the inner loop. **Size** [A]: 800 m radius at 1 m is 1,601 x 1,601 x 2 bytes = 5.1 MB; 2 km is 32 MB. Beyond that use PERF-TER-07. **Effect.** Removes a shift, a table load and a branch per sample, and makes the sample cost independent of tile boundaries; `03-performance.md` measured 24 to 38 ns per sample with lookups, and a contiguous window should approach the 1 to 2.4 ns per element of a plain column scan [E from P]. **Where.** `terrain`, M2 and M5. **Pitfall.** Per-tile base offsets must be applied during the copy so the window holds absolute centimetres (int32) or a single common base. **Verify.** ns per sample reported by the viewshed benchmark.

### PERF-TER-03 Integer slope comparison

**Pattern.** A sight line compares slopes. Compare by cross-multiplication on integers instead of dividing.

```ts
// Heights in cm, distance in steps along the major axis. No division, no trigonometry.
let maxNum = -0x40000000, maxDen = 1;            // steepest slope so far = maxNum / maxDen
const tNum = targetCm - dropCm[n] - eyeCm;       // target slope = tNum / n
for (let k = 1; k < n; k++) {
  const num = sampleCm(k) - dropCm[k] - eyeCm;   // dropCm: curvature and refraction, a precomputed table
  if (num * maxDen > maxNum * k) { maxNum = num; maxDen = k; }
  if (maxNum * n > tNum * maxDen) return k;      // blocked: first blocking step
}
return 0;                                        // visible
```

Products stay far below 2^53 (heights under 10^7 cm, steps under 10^5) [A], so the result is exact on every engine. Clearance is tracked as an integer scaled by `n` and divided once at the end. **Where.** `terrain` sight-line kernel, M2; it is also the inner loop of R2 and R3. **Verify.** Analytic fixtures (plane, cone, ridge, wall) and the cross-runtime golden hash.

### PERF-TER-04 Sampling along the major axis

**Pattern.** Step one cell along the major axis and interpolate linearly between the two neighbouring cells on the minor axis (two reads), instead of a four-cell bilinear sample at each step. This is the sampling used by the R2 and R3 family [F: Haverkort and Toma describe the grid-line model]. Use fixed-point weights (16 fractional bits) so the interpolation is integer. **Effect.** Half the memory reads per step [A]. **Note.** `03-performance.md` specifies bilinear samples. The two models give slightly different answers near edges, so this is a model choice that must be made once, written into the engine version, and used by both R2 and the R3 oracle. **Where.** `terrain`, M2.

### PERF-TER-05 Max pyramid: use it where it pays

`03-performance.md` found only 1.4 times from block skipping on ground-level rays, and I have no evidence against that. The pyramid still pays in three places. (1) **Certain accept:** if the straight line between eye and target stays above the block maximum of every coarse block it crosses, the pair is visible with no fine walk; this is common for elevated observers and across valleys. (2) **Group reject** between teams, as planned. (3) **Long rays** from high ground, where most of the ray is far above terrain. Per-tile min and max (PERF-FLY-07) give the top level free. **Rule.** Both shortcuts must be conservative so results are identical to the full walk; test that. **Where.** `terrain` and the `sim` visibility service, M2 and M8. **Verify.** Count fine samples per sight line with and without the pyramid on F-1000-typical; report the accept and reject rates.

### PERF-TER-06 Choosing the viewshed algorithm

**Evidence** [F: Haverkort and Toma, arXiv 1810.01946]: R3 walks a line to every cell, O(n sqrt n) for n cells, and is the accuracy reference. R2 walks a line to every perimeter cell, O(n), and its authors considered it a good approximation. XDraw computes each cell from its inner neighbours in constant time, O(n), and is the least accurate. Van Kreveld's radial sweep is O(n log n). The same paper reports that horizon-based and scan-order ("centrifugal") methods were fastest in practice on very large grids. **Recommendation.** Keep the plan: R2 by sectors for interaction, R3 as oracle. Add XDraw only as a candidate for the instant preview if the 8 m tier preview is not good enough: it touches each cell once in ring order [E]. Skip the sweep: its event sorting and balanced tree do not suit typed-array code at radii of a few kilometres [E]. **Sectors.** Because R2 is computed by sectors, a limited field of view (a range card's left and right limits, M6) computes only its own sectors, and a drag can refine the sectors nearest the pointer first. **GPU viewshed.** Shadow-map or ray-march techniques in a fragment shader are fast but give results that vary with the GPU; under DR-5 they could only ever be an unlabelled-data preview, and the 8 m CPU preview already covers that need. Not recommended. **Verify.** The planned R2-against-R3 agreement report.

### PERF-TER-07 Range-dependent resolution

**Pattern.** A cell at distance d subtends an angle proportional to 1/d. Sample the 1 m level out to about 2 km, the 2 m level from 2 to 4 km and the 4 m level beyond, using the maximum pyramid for blocking terrain so the coarse levels never hide a ridge. **Effect** [A]: a 5 km viewshed at 1 m covers 78.5 million cells; with banding it is 12.6 + 9.4 + 1.8 = about 24 million cell-equivalents, and the three materialised windows total about 77 MB (32 + 32 + 12.5). This is what makes "full 3 s at 5 km" plausible on 4 cores. **Cost.** The result differs slightly from a pure 1 m computation, conservatively (it may report "not visible" where a 1 m walk would find a gap). It needs a named assumption like PA-6, a legend note, and an R3 comparison at 1 m. **Where.** `terrain`, M2. **Verify.** Agreement rate against full-resolution R3 on T-synth-20k.

### PERF-TER-08 Sector-local order and octant code

**Pattern.** Process rays sector by sector and, inside a sector, in an order where successive rays touch neighbouring cells. Write the inner loop once for "major axis is +x" and map the other seven octants by swapping and negating indices outside the loop. Published work that relocates terrain into sector-aligned rows before computing reports large gains from the improved locality (about 8.8 times against common GIS tools) [F: arXiv 2003.02200; different problem scale]. For radii up to 2 km the materialised window already fits in L2 or L3, so the simpler step is enough [E]. **Where.** `terrain`, M2.

### PERF-TER-09 Store clearance, threshold later

**Pattern.** The viewshed kernel's native output is, per cell, the height a target would need to be seen (or the clearance for a given target height), as int16 centimetres. "Visible", "not visible" and "marginal" (PA-9) are thresholds applied when drawing (PERF-REN-10). **Effect.** Changing target height, the marginal band or the colour ramp costs nothing. During an observer drag only the observer moves, so everything is recomputed, but a height-only change of the target is free. **Where.** `terrain` (M2), products at M6 (range cards reuse the same raster). **Pitfall.** The cache key (observer cell, observer height, range, terrain hash, overlay revision) must not include the target height.

### PERF-TER-10 Open list for route search

**Pattern.** Costs are integers, and with a consistent heuristic the priorities A* removes never decrease, so a bucket queue works: an array of buckets indexed by priority modulo a window, each a typed-array stack. Push and pop are constant time against log n for a binary heap [U]. No decrease-key: push duplicates and skip nodes already closed. **Supporting arrays.** `g: Uint32Array`; parent direction in 4 bits (16 neighbours); a closed bitset; a `searchId` stamp per node so arrays are not cleared between searches. **Expected** [E]: 1.3 to 2 times over the typed-array heap; the plan's 410 ns per expansion is dominated by memory misses, so measure before committing. **Where.** `terrain`, M5. **Verify.** Expansions per second on a 2 km and a 20 km route; identical paths from both queues given a fixed tie-break.

### PERF-TER-11 Working memory proportional to the search

**Pattern.** `03-performance.md` notes that full-resolution arrays over 20 km need 3.6 GB. Allocate node state per 512-tile block from the scratch arena on first touch; memory then follows the corridor, not the map. **Where.** `terrain`, M5. **Verify.** Peak scratch bytes reported per route; the 20 km case under 200 MB [E].

### PERF-TER-12 Which search variants to use, and which to skip

| Variant | Verdict | Reason |
|---|---|---|
| Two-pass coarse then corridor (planned) | Keep | A two-level hierarchy. HPA* reports up to 10 times faster than A* with paths within 1 % of optimal after smoothing, using 10 x 10 clusters [F: Botea, Müller, Schaeffer] |
| Jump point search | Skip | The classic method needs uniform costs [U]. A weighted variant exists and prunes symmetric regions [F: AAAI 2023 abstract], but slope-dependent costs at 1 m leave little symmetry [E] |
| Theta* and other any-angle methods | Skip | Each relaxation needs a line check, and on weighted terrain the cost must be integrated along the line [U]. Smooth the 16-neighbour path afterwards and re-cost it instead |
| Bidirectional | Only if the gate is missed | Direction-dependent slope cost needs reversed edges backwards, and the meeting rule is subtle; at best 2 times [E] |
| Weighted heuristic | Only as a labelled preview | Faster but changes the route |

### PERF-TER-13 Shared-destination cost fields

**Pattern.** When many entities move to one objective, run one backward search from the goal (with reversed edge costs, because slope is directional) over the corridor and store cost-to-go (`Uint32`) and next-step direction (`Uint8`) per cell. Each entity then reads its next step in constant time. The same field draws "time to reach" bands for the route tool. Cache by (goal cell, movement class, cost revision). **Where.** `terrain` (M5), `sim` movement (M8), enemy rules (M11). **Effect.** One search instead of one per entity or per team. **Pitfall.** Memory: 5 bytes per cell over the corridor only.

### PERF-TER-14 Derived tiles and memory order

**Pattern.** Slope band and cost tiles are derived per tile on demand with one table load per cell (PERF-FLY-05) and cached with a revision in the key, as planned. **Morton order.** Inside a 512 x 512 tile (512 KB for elevation, about the size of an L2 cache) row-major order is already good for horizontal walks, and window materialisation removes tile layout from the kernels altogether. Morton order would complicate neighbour arithmetic and any WebAssembly kernel for a gain I cannot support with evidence; do not adopt it [E]. If vertical rays show cache misses in a profile, the cheaper fix is to materialise the window transposed for the steep octants. **Precomputation to avoid.** Per-cell horizon angles (8 or more bytes per cell) cost more memory than the whole terrain budget.

---

## 6. Spatial indexing for 1,000 moving entities (PERF-SPA)

### PERF-SPA-01 At this size the index is not the problem

**Measured** [P], 1,000 points, opposing pairs within 1.5 km:

| Method | Build | All queries, sparse (4,106 pairs) | All queries, dense (122,720 pairs) |
|---|---|---|---|
| Brute force over 499,500 pairs | none | 0.92 ms | 2.9 ms |
| Uniform grid, 128 m cells, counting sort | 0.07 ms | 0.54 ms | 4.5 ms |
| Uniform grid, 1,024 m cells | 0.005 ms | 0.57 ms | 4.8 ms |
| kdbush 4.1.0 | 0.05 ms | 0.97 ms | 8.6 ms |
| flatbush 4.9.0 | 0.07 ms | 0.93 ms | 4.3 ms |
| rbush 4.0.1 (bulk load) | 0.36 ms | 1.3 ms | 6.5 ms |

(The grid queries here visit each pair from both ends; iterating one side against the other would roughly halve them.) **Reading.** Every method costs about a millisecond or a few. The sight lines behind the pairs cost far more: 4,106 x 2.8 microseconds = 11 ms sparse, 344 ms dense [A on the plan's probe]. Effort belongs in checking fewer pairs (PERF-SPA-03 to 05), not in a cleverer index. **Choice.** Keep the uniform grid: it allocates nothing, its order is fixed by entity id, and it is trivial to snapshot. kdbush and flatbush allocate a result array per query and are static (rebuilt on every change); rbush is dynamic but object-based. They are good choices on the UI side (PERF-SPA-06), not in `sim`.

### PERF-SPA-02 Match the cell to the query

**Finding.** A 128 m grid answers a 1.5 km query by scanning 24 x 24 cells per entity, most of them empty; in the dense case it was slower than brute force [P]. **Pattern.** Use the 128 m grid for short-range questions (spacing, formation neighbours, close contact) and a second, coarse grid with cells about the size of the largest sensor range for the visibility cull, so a query reads 3 x 3 cells. Both rebuild by counting sort in microseconds. **Where.** `sim`, M8. **Verify.** Tick profile on F-1000-dense with each configuration.

### PERF-SPA-03 Cull by organisation first

**Pattern.** Teams are natural clusters. Keep a centre and radius per team (about 250 teams). Test team pairs across sides (15,625 as the plan computes) by distance minus radii against maximum range, then by the conservative pyramid test; only surviving team pairs expand to entity pairs. **Effect** [E]: the broad phase drops to tens of microseconds and its output is already grouped for the batch sight-line call. **Pitfall.** A straggler inflates a team's radius; cap the radius and treat outliers as their own group, by a deterministic rule.

### PERF-SPA-04 Reuse results while nothing moved

**Pattern.** A pair table indexed by `(i, j)` across sides: last result (2 bits), tick of last check, and the cell stamps of both entities at that check; 250,000 entries x 8 bytes = 2 MB [A]. When an entity enters a new cell, mark its row dirty. Only dirty rows, plus scheduled rechecks, produce sight lines. Stationary pairs cost nothing, and a defender who does not move never dirties its row. **Where.** `sim` visibility service, M8 (the plan's "reuse" step, made concrete). **Pitfall.** Terrain or obstacle edits during a run (smoke, breaches at M10) must dirty the affected region. **Verify.** Sight lines per tick as a time series for F-1000-typical; the target is under 1,800 at the median (the plan's figure).

### PERF-SPA-05 A declared, flat recheck schedule (PA-6)

**Pattern.** Range bands with periods, for example every tick under 300 m, every 2 ticks to 1 km, every 4 beyond. Stagger by `(pairIndex + tick) % period` so each tick carries an equal share. The schedule is a pure function of ids and tick, so it is deterministic and independent of load. **Never** schedule by remaining time budget ("check as many as fit in 5 ms"): that makes results depend on machine speed. **Verify.** Histogram of checks per tick; p99 over mean at most 1.3 [E]. The loss of fidelity is measured against the every-tick reference, as PA-6 requires.

### PERF-SPA-06 Picking and selection on the render side

**Pattern.** For a click or tap, a linear scan of at most 1,000 interpolated screen positions costs a few microseconds [A from P]; no index is needed. For rubber-band selection over many static graphics (M4), build a flatbush index when graphics change. **Where.** `app:widgets/map-canvas`, M3 and M4.

---

## 7. Rendering (PERF-REN)

MapLibre GL JS 6.21.0 is WebGL2 only [F: migration guide]. Its guidance for many points is: fewer features, allow overlap, simpler styles, a lower source `maxzoom` [F: large-data guide].

### PERF-REN-01 Path A: what a GeoJSON `updateData` costs

**How it works** [F: `geojson_source.ts`]. `updateData(diff)` needs a unique id per feature (`promoteId`). The diff is applied on the main thread, sent to the worker (one worker on Chromium), which re-cuts the affected tiles and lays out their symbols; buckets return to the main thread for placement and upload. Only tiles touched by changed features reload; with 1,000 units moving every tick that is most visible tiles. While one update is in flight, further diffs are merged and wait. **Consequences.** (1) The update rate is the worker's turnaround, not the frame rate. (2) Positions on screen lag the sim by at least that turnaround. (3) There is no way to interpolate between ticks on the GPU; smooth motion would need a new diff every frame. **If Path A is kept:** `promoteId`; one source for moving units only; `icon-allow-overlap` and `icon-ignore-placement` true; no text in the same layer; source `maxzoom` around 12 to 14; `await` each `updateData` promise before sending the next (an earlier MapLibre bug let memory grow when data was set faster than the worker handled it [F: changelog, #8585]; back-pressure is the caller's job). **Expectation** [E]: fine for symbols that jump once per tick at 1x; unlikely to give smooth motion at 60 frames per second. The M1 benchmark decides.

### PERF-REN-02 Path B: one instanced draw in a custom layer

**Pattern.** A `CustomLayerInterface` with `renderingMode: '2d'`; `render(gl, args)` receives projection data including `defaultProjectionData.mainMatrix` [F: `custom_style_layer.ts`]. One static quad, one per-instance buffer, one `drawArraysInstanced`.

```glsl
// Per instance: previous and current position as float32 offsets from a Mercator origin
// near the pack centre, heading at both ticks, atlas layer, flags.
uniform mat4 u_matrix;   // mainMatrix * translate(origin), composed in float64 on the CPU
uniform float u_alpha;   // 0..1 between the two published ticks (PERF-MEM-11)
vec2 p = mix(a_prev, a_curr, u_alpha);
gl_Position = u_matrix * vec4(p, 0.0, 1.0);
gl_Position.xy += a_corner * u_sizePx * gl_Position.w / u_viewportPx;  // fixed pixel size
```

**Key points.** (1) Upload the instance buffer once per published tick (about 24 KB), not once per frame; the shader interpolates, so a frame costs one uniform and one draw. (2) Precision: float32 has 24 bits, so absolute Mercator coordinates in 0..1 resolve to about 2.4 m at the equator [A: 40,075 km / 2^24]. Subtract an origin on the CPU in float64 and upload offsets; within 20 km they resolve to millimetres. (3) UTM to Mercator is not affine over 20 km (the Mercator scale changes about 0.25 % across the pack at Greek latitudes [A: tan 38 degrees x 20 km / 6,371 km], tens of metres if ignored), so convert each position on the CPU at tick rate through a small precomputed bilinear grid (for example 64 x 64 control points, built once with proj4 in `app`). This is display code; floats are fine and never return to the sim. (4) MapLibre now skips symbol re-placement when a repaint comes only from a custom layer [F: changelog, #8208], so `triggerRepaint()` every frame is cheap. **GL hygiene.** Own program and vertex array object; unbind them before returning; assume nothing about MapLibre's state. **Where.** `app:widgets/map-canvas`, benchmark at M1, decision at M3 (PA-7). **Verify.** R-1000 frame-time percentiles; a visual test at maximum zoom for jitter.

### PERF-REN-03 Aggregation as level of detail

**Pattern.** Echelon aggregation by zoom (planned) produces a different instance list, built at tick rate. Add hysteresis around each zoom threshold and a short cross-fade so symbols do not flicker when the zoom hovers at a boundary. **Where.** `app:widgets/map-canvas`, M3.

### PERF-REN-04 Icon atlas as a texture array

**Pattern.** The symbology worker renders icons with mil-sym-ts-web (which outputs SVG and uses the browser canvas [F: README]), draws them on an `OffscreenCanvas`, and transfers an `ImageBitmap`. The render thread writes it with `texSubImage3D` into one layer of a `TEXTURE_2D_ARRAY` (WebGL2): 256 layers of 128 x 128 RGBA is 16.8 MB before mipmaps. A texture array needs no gutters, cannot bleed between icons, and mipmaps work per layer; the instance carries a layer index. Limit uploads to a few icons per frame. Use premultiplied alpha consistently. **On Path A instead:** `map.addImage` with `setMissingStyleImageResolver` for lazy loading [F: v6 guide]; MapLibre now batches image broadcasts per frame [F: changelog, #7614]. **Unverified.** Whether mil-sym-ts-web runs unmodified in a worker with `OffscreenCanvas`, and whether Chromium decodes SVG through `createImageBitmap` inside a worker. The project publishes web-worker samples [F], which is encouraging; make it the first M3 spike. Fallback: rasterise on the main thread during idle time, a few icons per frame.

### PERF-REN-05 Labels

1,000 text labels cost more than 1,000 icons. **Pattern.** Rasterise each distinct label once into a label atlas (PERF-FLY-08) and draw it as a second instanced quad anchored to the symbol, with the same interpolation. Show labels only above a zoom threshold, for selected or hovered units, or by echelon priority. Use DOM elements only for the handful of selected units (callouts). **Avoid** a MapLibre text layer for moving labels: it would lag the icons (PERF-REN-01) and bring collision work back. **Where.** M3.

### PERF-REN-06 Interpolation details

Positions interpolate linearly. Headings are uint16 binary angles: the signed 16-bit difference is the shortest arc, with no branches. A "teleport" flag per instance (set when an entity is placed, not moved) disables interpolation for that tick. On pause, `alpha` is 1.

### PERF-REN-07 Picking on the CPU

**Pattern.** Hit-test in screen space against the same interpolated positions and icon boxes used for drawing, topmost first, with a 44-pixel touch tolerance. **Why not colour picking.** It needs an extra render pass and a pixel read-back, which stalls the pipeline unless made asynchronous. MapLibre itself replaced a framebuffer read-back with a CPU ray cast for terrain picking, citing "no GPU stall on pointer events" [F: changelog, #8158]. At 1,000 items the CPU test is microseconds (PERF-SPA-06).

### PERF-REN-08 deck.gl as the alternative

**Facts.** deck.gl 9.4.2 can render into MapLibre's WebGL2 context ("interleaved") through `@deck.gl/maplibre` [F]. Its instanced layers stay fluid up to about a million items; picking draws into an off-screen buffer [F: performance guide]. **Cost.** A large dependency for one layer; its attribute-update model must be bent to per-tick binary updates; GPU picking; and one more library tied to MapLibre's internals (compatibility of 9.4 with MapLibre 6.21 not verified today). **Recommendation.** Write the custom layer (about 400 lines [E]). Reconsider deck.gl at M13 if the analytics screens want its aggregation layers.

### PERF-REN-09 WebGL2 features worth using

Instancing and vertex array objects (PERF-REN-02); texture arrays (PERF-REN-04); immutable storage (`texStorage2D`/`3D`, which MapLibre itself adopted [F]); integer textures (`R8UI`, `R16I`) read with `texelFetch` for analysis rasters; a uniform buffer for per-frame values shared by the symbol and label programs; pixel buffer objects with `fenceSync` if a read-back is ever needed; `EXT_disjoint_timer_query_webgl2` for GPU timing where the driver exposes it (PERF-MSR-06).

### PERF-REN-10 Analysis overlays: upload values, colour in the shader

**Pattern.** Upload the raw result (clearance in centimetres, exposure count, slope band, mobility class) as a single-channel texture and colour it in the fragment shader through a 256 x 1 lookup texture and a few uniforms. Changing the ramp, the visible/marginal threshold (PERF-TER-09) or the opacity is then a uniform change with no upload. Use nearest filtering for class rasters. **Geometry.** Rasters are UTM-aligned; place each tile's four corners in Mercator and let the quad warp; the error inside a 512 m tile is far below a pixel [E]. **Simplest first version (M2).** One `image` source updated with `updateImage({ image })`, which accepts an `ImageBitmap` or `ImageData` directly [F: changelog 6.x], coloured in the worker. Move to the shader version when the overlay must respond to sliders. **Memory.** 100 visible tiles of 512 x 512 x 2 bytes is 52 MB of texture [A]; evict with the tile cache.

### PERF-REN-11 WebGPU

MapLibre GL JS has no released WebGPU backend: its roadmap lists a WebGPU path as a later phase of "graphics modernization", in progress, with no date [F: roadmap page; the 6.21 changelog has no WebGPU entry]. Chromium's WebGPU on Linux is still limited to some GPUs [F: MDN data: "Linux (Intel Gen12+ GPUs only)" from 144]. One instanced draw of 1,000 quads gains nothing from it. No action; this agrees with `03-performance.md`.

### PERF-REN-12 Draw only when something changed

**Pattern.** No permanent animation loop. Repaint while the sim runs, the camera moves or an overlay updates; when paused and idle the app draws nothing. Cap the map's pixel ratio (for example at 2) so a 4K display does not quadruple the fill cost. **Verify.** Idle CPU and GPU use near zero with the app paused (PERF-MSR-04).

---

## 8. React UI (PERF-UI)

### PERF-UI-01 Three tiers of state

1. **Simulation state:** shared memory; React never sees it.
2. **Frame-rate UI state** (clock readout, slider thumb during a drag, hover, rubber band): refs and direct DOM or canvas writes from one animation-frame callback.
3. **Document state** (scenario, selection, settings): an external store read through selectors.

**Where.** All of `app`; set the rule at M0 and enforce it in review. **Verify.** React Profiler during a 60x run shows zero commits per tick.

### PERF-UI-02 `useSyncExternalStore` with selectors

**Rules** [F: React reference]. `getSnapshot` must return the same reference while the data is unchanged, or React re-renders endlessly; `subscribe` must have a stable identity; store updates are synchronous. **Pattern.** The command store (M3) keeps immutable snapshots per slice; hooks select the smallest slice (`useUnit(id)`, not `useScenario()`); derived data is memoised per input identity. A library is optional: zustand 5.1.0 is a thin layer over this hook and supports subscribing without rendering [F: README]; a hand-written store of about 40 lines fits the command pattern already designed. Do not put changing values in React context. **Verify.** Editing one unit re-renders one row.

### PERF-UI-03 One frame bus for live readouts

**Pattern.** A single animation-frame callback reads the shared header (tick, speed achieved, counts) and writes `textContent` on a few nodes through refs. Throttle text to about 10 updates per second; the slider thumb moves by `transform`. **Where.** `app:features/control-time`, time slider, M7 and M9.

### PERF-UI-04 React Compiler

React Compiler is stable (babel-plugin-react-compiler 1.0.0 is `latest` on npm [F]). It memoises components and hooks at build time and requires code that follows the Rules of React [F: react.dev]. **Recommendation.** Enable it from M0 with its lint rules, so code is written to its rules from the first component. It removes most hand-written `memo`, `useMemo` and `useCallback`. It does not fix coarse subscriptions, long lists or layout work; PERF-UI-02 and 05 still apply. **Unverified.** Build-time cost and set-up under Vite 8 in this toolchain; measure at M0.

### PERF-UI-05 Virtualise every long list and grid

**Options** [F: npm, docs]. TanStack Virtual (react-virtual 3.14.33) is headless; a grid uses a row virtualiser and a column virtualiser; `overscan` defaults to 1. react-window 2.5.5 is simpler; its grid needs cell sizes known ahead. react-virtuoso 4.18.24 suits variable-height lists that follow their tail. Canvas grids (glide-data-grid 6.0.3) suit very large tables. **Recommendations.** Synchronisation matrix (M4): TanStack Virtual in two dimensions, fixed 44-pixel rows and fixed column width so nothing is measured, sticky headers through `rangeExtractor`, cells positioned by `transform`. Event inspector (M9, M12): a virtual list whose rows are decoded on demand from the binary log index (PERF-FLY-04); never hold a million event objects in state; a "follow" mode pins to the tail. Capability tables (M3): a virtual list is enough. **Verify.** Scroll traces at 60 frames per second with 500 rows x 200 columns; DOM node count stays constant while scrolling.

### PERF-UI-06 Containment and layout

**Pattern.** `contain: strict` on the map container and on fixed-size panels, `contain: content` on virtual rows, `content-visibility: auto` with `contain-intrinsic-size` on collapsed or off-screen panels (Chrome 85 [F]). Read layout (sizes, positions) before writing styles within a frame; never call `getBoundingClientRect` inside a pointer-move handler; observe sizes with `ResizeObserver`. **Verify.** No "forced reflow" warnings in a drag trace.

### PERF-UI-07 Input latency

**Pattern.** Pointer handlers only record the latest position; work happens once per frame. Use `getCoalescedEvents()` where a drag needs every sample (freehand drawing). `touch-action: none` on the map; passive listeners elsewhere. Wrap filter-as-you-type in a transition so typing stays responsive. **Verify.** A `PerformanceObserver` for `event` entries (and `long-animation-frame` [U]) in the Playwright runs; the gate is the plan's p95 of 50 ms.

### PERF-UI-08 Charts

Batch analytics (M13) draw to canvas from typed arrays produced in a worker. Avoid one SVG node per data point above a few thousand marks [E].

---

## 9. I/O and formats (PERF-IO)

### PERF-IO-01 Event records

**Measured** [P], 1,000 events: `JSON.stringify` 270 microseconds and 90.8 KB; `JSON.parse` 266; fixed binary records through `DataView` 5.2 microseconds and 24 KB; through a `Uint32Array` 3.0. **Pattern.** In the sim, an event is a fixed header (tick, type id, length) plus little-endian fields appended to a chunk; the type descriptor table is in the file header (PERF-FLY-04). If the approved log must be text, generate the text from the binary records in the writer process or a dump tool, not inside the tick. V8's `JSON.stringify` did get more than twice as fast in 2025, but only on its fast path (no replacer, no indentation, plain data objects) [F: V8 blog]; it still allocates. **Where.** `domain` formats and `sim` writer, M8.

### PERF-IO-02 Track file layout

**Pattern.** Blocks of 64 ticks: a keyframe (absolute int32 columns), then deltas stored column by column per entity, then a general compressor per block; a block offset table at the end of the file. **Measured** [P] on synthetic int16 deltas: column-per-entity order compressed 4.0 times against 3.3 times in tick order with the same codec. A per-tick bitset of entities that moved lets stationary ones cost one bit. Keep deltas as fixed int16 and let the compressor remove the redundancy; variable-length integers (zigzag plus LEB128) save little once a compressor follows and they prevent indexing a delta by position. Use them only for sparse fields in event records. **Scrub** stays as planned: one seek, one block decode, at most 63 additions per entity. **Where.** `domain`, `sim`, M8 and M12. **Verify.** Bytes per entity-tick on S-9000; scrub p95.

### PERF-IO-03 Compression: what is really available offline

**Facts.** Node 24's `zlib` includes Zstandard, but the Node 24 documentation still marks it "Stability: 1 - Experimental" (added in 22.15 and 23.8) [F]. `CompressionStream` in Chromium supports `gzip`, `deflate` and `deflate-raw`; MDN's compatibility data lists `zstd` (and `brotli`) as unsupported in Chrome [F]. So Zstandard exists in the main and utility processes and the command line, not in renderer workers. **Measured** [P; small blocks, noisy VM]: Zstandard level 1 compressed at 170 to 200 MB/s and decompressed at 300 to 500 MB/s; gzip level 1 at 27 to 140 and 170 to 400; gzip level 6 compressed at about 20 MB/s. A two-dimensional predictor (left + up - upper-left, zigzag) before the codec raised the terrain tile ratio from 1.08 to about 2.3 on my synthetic tile. **Pattern.** (1) Run files (log, track): written by the main or utility process with Node `zlib`; choose Zstandard level 1 to 3 if an experimental API is acceptable, otherwise `deflate-raw` level 1. The digest is over uncompressed bytes (planned), so the codec can change later. (2) Terrain tiles: decoded in terrain workers, so either `DecompressionStream('deflate-raw')` (native, asynchronous) or a small WebAssembly decoder that writes straight into the arena slot (synchronous, one copy fewer). Benchmark both at M2 on real lidar tiles. (3) Always apply the predictor first.

### PERF-IO-04 Ranged reads

**Pattern.** PMTiles and the grid store are read by byte range. In Node: one open `FileHandle` per file and positional `read` into a view of the destination; coalesce adjacent tiles into one read. In the renderer: `fetch` with a `Range` header through `app://` (support in `protocol.handle` is undocumented, as the plan notes; the M0 spike decides). Node has no memory-mapped files without a native module; positional reads plus our own cache serve the same purpose, and the operating system's page cache is the second level, so do not also cache compressed bytes. **Unverified.** Whether Node's `fs.read` writes directly into a `SharedArrayBuffer`-backed view in Node 24; if not, one copy per tile is added. Test at M0.

### PERF-IO-05 Writing without blocking the tick

**Pattern.** The sim appends to a chunk (for example 256 KB). A full chunk is transferred to the writer, and the sim takes a recycled chunk from a small pool. The writer appends to a stream. The queue of unwritten chunks is bounded (for example 16 MB); when it is full the sim's clock slows, and nothing is dropped. **Where.** `sim`, `app:shared/api`, `tools` runner, M8 and M9. **Verify.** Throttle the disk in a test; the run completes with an identical digest.

### PERF-IO-06 Snapshots

A snapshot is a header (schema hash, tick) plus a raw copy of the state buffer and queues, about 200 KB as planned; taking one is a memory copy at a tick boundary. Keep a ring of recent snapshots in memory for instant branching (M12).

### PERF-IO-07 Hashing

**Measured** [P], 64 MB input:

| Hash | Implementation | Speed |
|---|---|---|
| SHA-256 | Node `crypto` (hardware instructions) | 1,250 MB/s |
| SHA-256 | hash-wasm 4.13.0 (WebAssembly) | 217 MB/s |
| BLAKE2b-512 | Node `crypto` | 733 MB/s |
| BLAKE3 | hash-wasm (no SIMD) | 535 MB/s |
| XXH64 | hash-wasm | 5,028 MB/s |
| XXH3-64 | hash-wasm | 3,700 MB/s |
| CRC-32 | Node `zlib.crc32` | 3,200 MB/s |
| Word-wise multiply-xor | plain TypeScript over `Int32Array` | 2,258 MB/s |

For a 48 KB state: SHA-256 in Node 39 microseconds, XXH3 in WebAssembly 9.5. **Availability.** SHA-256 is in Node (`crypto.hash` one-shot [F]) and in the renderer through Web Crypto, but Web Crypto is asynchronous and cannot hash incrementally, which is awkward for a streaming run digest. BLAKE3 is not in Node's built-in list (checked on Node 22; no mention in the Node 24 documentation). xxHash needs no native module: the same WebAssembly bytes run in Node and in the renderer, and a pure TypeScript version is fast enough as a fallback. **Recommendation.** Run digests and per-tick state checks: XXH3 (128-bit) or XXH64 through one vendored WebAssembly module, identical in every runtime. Content hashes that people or other tools may check (terrain packs, the assumption hash, files in a bundle): SHA-256. All are deterministic functions of bytes; the bytes are little-endian typed arrays, so assert little-endian at start. **Verify.** The M0 golden test (one byte string, same hash on Node 24, Node 26, Electron) for each chosen algorithm.

### PERF-IO-08 JSON only at the edges

Scenario files stay JSON (readable, diffable, byte-stable as planned) with a hand-written canonical writer. JSON and structured clone never carry per-tick data (PERF-MEM-06). Parse files over about 1 MB in a worker and transfer compiled tables, not object trees.

### PERF-IO-09 Where Zod validates

**Measured** [P], a 7-field event object: Zod 4.6.7 208 ns per object; 681 ns with `jitless`; a hand-written guard 23 ns. **Fact.** Zod 4's fast object parser generates code with `new Function`; where that is blocked it falls back to the slower path, and its probe is reported as a content-security-policy violation unless `z.config({ jitless: true })` is set [F: Zod source]. The renderer's policy forbids `eval`, so set `jitless` there. **Pattern.** Validate where data crosses a trust boundary: file open, import, CSV, IPC arguments in the main process. Never per tick, per message or per binary record; a binary frame checks magic, version and length. A 5,000-object scenario costs about 3.5 ms even without the fast path [A], so this is about placement, not speed. **Where.** `domain` schemas, `app:shared/api`, from M3.

### PERF-IO-10 Load is parse, validate, compile

Loading ends by compiling the validated document into the runtime tables of PERF-FLY-01 and 05. Engines never traverse the document model.

---

## 10. Start-up, memory and build (PERF-BLD)

### PERF-BLD-01 Split by page and by thread

**Pattern.** One chunk per page (`plan`, `rehearse`, `simulate`, `review`, `analyse`, `tactics-library`) through dynamic `import()`; one bundle per worker; the engines only in worker bundles. mil-sym-ts-web (about 10 MB unpacked) is imported only by the symbology worker, which starts on the first symbol request or in idle time after the first map frame. Electron's own guidance is the same: load less, load later, do not block the main process [F: Electron performance tutorial]. **Pitfall.** Feature-Sliced public APIs are barrel files; one careless import can pull a page's dependencies into the entry chunk. Mark packages `sideEffects: false` and gate the entry chunk size (PERF-MSR-09). **Where.** `app`, M0 structure; M3 for symbols. **Verify.** Bundle report per build; cold start to first map frame.

### PERF-BLD-02 Turn on V8's code cache for `app://`

**Facts** [F: Electron docs]. A custom scheme gets V8 code caching only if registered with `codeCache: true`, which works only together with `standard: true`. `webPreferences.v8CacheOptions` controls the policy; the default `code` is heuristic (V8 caches a script only after it has been seen more than once [F: V8 "Code caching"]), while `bypassHeatCheck` caches from the first load. **Pattern.** Register `app` with `standard`, `secure`, `supportFetchAPI`, `stream` and `codeCache`; set `bypassHeatCheck`; keep script URLs stable between runs of the same build. In Node (main process helpers, the command-line runner), call `module.enableCompileCache()` [F: Node docs]. **Unverified.** How Electron keys and invalidates code cache entries for a custom protocol across app updates; measure first, second and third start at M0. **Effect** [E]: tens to hundreds of milliseconds off a warm start for a multi-megabyte bundle.

### PERF-BLD-03 Custom V8 snapshots: hold in reserve

Electron can load a custom V8 snapshot (`electron-mksnapshot`, and the `loadBrowserProcessSpecificV8Snapshot` fuse for the main process); with a custom snapshot the main process boots Node from source, which costs part of what the snapshot saves [F: Electron fuses]. It is intricate and couples the build to V8 internals. Use it only if M0 misses the 3 s cold start after PERF-BLD-01 and 02.

### PERF-BLD-04 ASAR

Files in an ASAR archive are read through Electron's patched `fs`; some APIs must extract a file to a temporary location first [F: ASAR docs]. **Pattern.** Application code inside ASAR (with integrity checking, as the fuse plan implies); large binary assets that are read by range or mapped by other code (WebAssembly modules, fonts, sample data) unpacked; terrain packs always outside. **Verify.** Cold start with and without ASAR at M0; a test that no temporary extraction happens at run time.

### PERF-BLD-05 Memory accounting

**Pattern.** Every large consumer registers with a small memory ledger: terrain arena (bytes in use and cap), overlay textures, icon and label atlases, track ring, snapshot ring, scratch arenas. A debug panel and the benchmark output show the ledger beside process numbers from `app.getAppMetrics()` and `process.getProcessMemoryInfo()` [F: Electron API]. Caps come from the hardware profile (the 8 GB table in section 0). **Where.** `app:shared`, `terrain`, from M2. **Verify.** Ledger total within 15 % of measured growth over baseline [E].

### PERF-BLD-06 Heap limits and young generation

The renderer's V8 heap is capped at 4 GB by pointer compression [F]; this app should sit near 0.4 GB, so the cap is irrelevant if PERF-DOD-05 holds. If a worker does allocate (statistics, JSON import), a larger young generation reduces scavenges: `--max-semi-space-size` is documented for Node, and each extra MiB adds 3 MiB of heap [F: Node CLI]; Electron passes V8 flags with `--js-flags` [F]. Use `resourceLimits` on batch workers so a leak fails fast instead of swapping the machine [F: Node `worker_threads`].

### PERF-BLD-07 Finding leaks

**Pattern.** (1) Sample `performance.measureUserAgentSpecificMemory()` (available because the app is cross-origin isolated [F: MDN]) and the ledger every minute in long runs. (2) Compare three heap snapshots around a repeated action (open and close a scenario 10 times) and look for classes whose count grows by 10. (3) Count our own GPU objects (textures, buffers) in a registry; WebGL has no API to list them. (4) Usual suspects here: MapLibre sources, layers and images never removed; listeners on the map; detached panels kept by closures; intern tables (PERF-FLY-04); worker isolates never terminated. **Where.** `tools/bench`, from M3.

### PERF-BLD-08 Soak early, not only at M14

The 8-hour soak is planned for M14. Add a 30-minute scripted loop (open pack, run at 60x, scrub, small batch, close) to the nightly job from M9. Gate on the slope of resident memory after a warm-up period, for example under 5 MB per hour [E], not on a single end value.

---

## 11. Measuring (PERF-MSR)

### PERF-MSR-01 Microbenchmark design

**Facts.** tinybench 6.2.5 warms up automatically (at least 250 ms and 16 calls, samples excluded) and reports latency and throughput statistics with percentiles and margin of error [F: README]. **Pattern.** (1) Inputs generated from an integer seed. (2) Every benchmark folds its output into a checksum that is asserted, which both prevents dead-code elimination and makes each benchmark a correctness test. (3) One kernel per process: benchmarks sharing a process share type feedback, so the order of cases changes results (the 6-shape row in PERF-DOD-01 is this effect). (4) Repeat each process at least 5 times and report the median of medians; variation between processes exceeds variation within one [E]. (5) Report median and p99, never the mean alone. **Where.** `tools/bench`, M0.

### PERF-MSR-02 Regression detection that survives noisy runners

The plan divides by a calibration loop and fails above 15 %. Two additions. (1) **Interleaved A/B on the same runner:** run baseline and candidate alternately (10 or more pairs) and gate on a confidence interval of the ratio of medians (bootstrap or a rank test), failing when the lower bound exceeds about 1.05 [E]. This cancels most machine noise. (2) **Change-point detection on the nightly history** to catch slow drift that no single pull request triggers: the Hunter work uses E-divisive means with a t-test and recommends p = 0.05, a minimum change of 5 % and windows of about 30 points, and notes that fixed thresholds need constant retuning [F: arXiv 2301.03034]. **Calibration caveat.** One arithmetic loop does not track memory-bound kernels; use two calibrators, one arithmetic and one large-stride memory walk [E].

### PERF-MSR-03 Count operations as well as time

**Pattern.** Each kernel exports exact counters: samples read, nodes expanded, sight lines run, pairs culled at each stage, tiles touched, scratch bytes. Counters are deterministic, so every pull request can gate on them with zero tolerance on any machine, while wall-clock gates run on the reference machine. A counter change with no time change is still a finding. **Where.** All engines, from M2. This is the cheapest strong gate in this file.

### PERF-MSR-04 Frame-time percentiles

**Pattern.** Record animation-frame intervals into a preallocated `Float32Array` ring; report p50, p95, p99, maximum and the count over 16.7 and 33.3 ms per scenario phase. Playwright reads the ring. For attribution, record a Chromium trace: Electron's `contentTracing` API records from the main process with chosen categories [F], and DevTools or Perfetto opens the result. **Where.** `tools/bench`, M1 onwards.

### PERF-MSR-05 User Timing in every thread

`performance.mark` and `measure` work in workers and in Node. Wrap them in one `span(name)` helper that a build flag removes from release builds. For always-on telemetry use shared counters and power-of-two histograms in a small shared block, read by the frame bus; never post a message per measurement.

### PERF-MSR-06 GPU time

Wrap the custom layer's draws in `EXT_disjoint_timer_query_webgl2` queries where the extension exists (listed for Chrome since 70 [F: MDN data]; drivers may withhold it). Otherwise compare frame time with the layer on and off. Never call `gl.finish()` outside a benchmark.

### PERF-MSR-07 De-optimisation and inline-cache tracing

**Pattern.** Run engine benchmarks with `--trace-opt --trace-deopt` (in Electron: `--js-flags="--trace-opt --trace-deopt"` [F: Electron switches]). Keep a list of hot functions; a job fails if any of them de-optimises after warm-up. The trace text differs between V8 versions, so parse loosely and expect to adjust it across Node 24, Node 26 and Electron. A dedicated test may use `--allow-natives-syntax` and `%GetOptimizationStatus` on kernels; never in product code [U]. **Where.** `tools/bench`, M2.

### PERF-MSR-08 Allocation profiling

`--heap-prof` and `--cpu-prof` in Node [F]; allocation sampling in DevTools for the app; the GC-observer gate of PERF-DOD-05 in tests. In renderer workers there is no GC observer; use a trace or memory sampling.

### PERF-MSR-09 A budget file and a gate

One file is the single source for budgets; `03-performance.md` tables are generated from it.

```json
{ "id": "sim.tick.f1000-typical.p50", "fixture": "F-1000-typical", "metric": "tick_ms",
  "stat": "p50", "budget": 5, "unit": "ms", "gate": "ref-machine", "regress": 0.15,
  "since": "M8", "patterns": ["PERF-DOD-05", "PERF-SPA-04"] }
```

`gate` is one of `ref-machine` (absolute, reference hardware), `ci-ratio` (interleaved A/B, PERF-MSR-02) or `counter` (exact, PERF-MSR-03). A result record carries the budget id, value, sample count, commit, runtime versions and a hash of the hardware profile. The gate tool prints a table into the pull request and fails on any exceeded budget. Validate both files with Zod (a correct use of it: a trust boundary, once). **Where.** `tools/bench`, M0.

---

## 12. Batch throughput (PERF-BAT)

**Restated arithmetic** [A]. 500 runs x 9,000 ticks = 4.5 million ticks in 300 s. With physical cores minus one: 3 workers on 4 cores gives 0.20 ms per tick; 5 workers on 6 cores gives 0.33 ms; at the plan's 0.8 scaling efficiency, 0.16 and 0.27 ms. A platoon fixture of 50 entities has 25 x 25 = 625 opposing pairs; checked every tick at 2.8 microseconds each that is 1.75 ms, five to ten times the budget. So even platoon batches depend on PERF-SPA-04 and 05; this is not only a 1,000-entity concern.

### PERF-BAT-01 Threads inside one utility process

**Pattern.** As planned: one Electron utility process, running the same module as the command-line runner, with `worker_threads` inside. **Why threads, not processes.** Threads share one read-only terrain arena and compiled tables through `SharedArrayBuffer`; processes would each hold a copy, which 8 GB cannot afford. Each worker has its own isolate and heap, so one run's garbage collection never pauses another. A crash in one worker can be caught and the run retried from its seed. **Where.** `tools`, `sim`, M13 (spike at M0).

### PERF-BAT-02 Worker count

Physical cores minus one while the app is in use; all physical cores when run from the command line. Node reports logical processors (`os.availableParallelism()` [F]), not physical cores, so the hardware probe must measure the scaling curve and store the chosen count. Expect little from a second hardware thread per core on memory-bound kernels [E].

### PERF-BAT-03 Keep engines warm; reset by image

**Pattern.** Workers live for the whole batch. The initial state of a scenario is compiled once into a byte image; a run starts by copying the image over the state buffer (tens of kilobytes) instead of rebuilding from the document. Optimised code stays hot. Give each worker one short untimed warm-up run. **Pitfall.** Reuse is only safe if reset restores everything: state buffer, queues, arenas, caches that hold run-specific data, counters. **Verify.** Extend the planned "identical for 1, 2 and N workers" test: run k on a reused worker equals run k in a fresh process, for random k.

### PERF-BAT-04 Read-only shared terrain

Load and pin the scenario's operating window before the first run; derive cost tiles once. After that the terrain is immutable, so kernels need no synchronisation at all. Cap the batch arena (for example 0.5 GB); a platoon area of 5 x 5 km needs about 100 MB [A, from the plan].

### PERF-BAT-05 Claim runs with one atomic counter

```ts
for (;;) {
  const run = Atomics.add(ctl, NEXT_RUN, 1);   // returns the previous value
  if (run >= totalRuns || Atomics.load(ctl, STOP_AT) <= run) break;
  runOne(seedOf(run), resultSlot(run));        // fixed slot per run index
}
```

Results land in fixed slots by run index; summaries are reduced in index order on one thread. Completion order therefore cannot affect any output. Paired designs (same seeds across courses of action) schedule the pair members next to each other so paired statistics become available early.

### PERF-BAT-06 Early stopping at fixed checkpoints

Evaluate the stop rule only when all runs up to a checkpoint index are complete (every 50 runs, say), in index order. On stop, set `STOP_AT`; runs above it are discarded even if finished. The number of runs in the result is then independent of worker count and timing, which the batch digest test needs.

### PERF-BAT-07 A lean run mode that changes no result

In batches: no track file, no display ring, events filtered to those the statistics read, and the state digest taken at the end or every N ticks. **Verify.** Final-state digest equal between lean and full modes, as a property test.

### PERF-BAT-08 Protecting scaling efficiency

Threats to the 0.8 gate: memory bandwidth (terrain sampling in every worker), shared last-level cache, thermal limits on laptops, and false sharing. For the last, give each worker's counters and result header their own 64-byte-aligned block. **Measure.** Runs per second for 1 to N workers; efficiency = T1 / (N x TN); record processor temperature or frequency if the platform exposes it.

---

## 13. Where current evidence contradicts or strains `03-performance.md`

| # | Item in `03-performance.md` | Finding | Suggested change |
|---|---|---|---|
| C1 | Working assumption of 8 cores and 16 GB; 4 GB resident; terrain cache 2.5 GB | The owner's target is 4 to 6 cores and 8 GB (project memory). 4 GB resident on 8 GB leaves too little for the system; a full pack with pyramid (2.5 GB, and more with the canopy layer the owner added) cannot be resident | Restate: app about 3.3 GB, terrain cache 1.0 to 1.2 GB [E]; confirm at M0 |
| C2 | Batch "on 6 workers", 0.4 ms per tick | Not possible on 4 to 6 cores with one kept free. Budget is 0.20 to 0.33 ms per tick; a 50-entity fixture checked naively needs 1.75 ms [A] | Restate the gate for 3 and 5 workers; make pair reuse and the schedule part of the batch fixture |
| C3 | Terrain workers "cores minus 3, at least 2", plus sim and symbology workers | On 4 cores that is main + GPU + MapLibre's worker + sim + symbology + 2 terrain: about 7 runnable threads | Pool sizes from the table in section 0; symbology worker on demand |
| C4 | "Sim writes a back buffer and flips an index"; renderer interpolates between the last two ticks | With two buffers the writer's next target is a buffer the reader still needs | Three slots and a sequence check (PERF-MEM-02) |
| C5 | Uniform 128 m grid for the range cull | For ranges of 1 km and more it was no faster than brute force and slower when dense [P]; at 1,000 entities the cull costs 1 to 5 ms either way | Two grids or team-level cull (PERF-SPA-02, 03); keep 128 m for short-range queries |
| C6 | Symbols: "per-frame upload 1,000 x 16 bytes" | Works, but absolute Mercator in float32 resolves only to about 2 m, and UTM to Mercator is not affine over 20 km | Origin-relative offsets, CPU projection per tick, interpolation in the shader (PERF-REN-02) |
| C7 | Chromium "caps one allocation near 2 GiB" | Source last updated November 2023; V8's own design limit is 32 GB per buffer; Chromium's present cap is unknown to me | No change (256 MB blocks are safe); M0 measures |
| C8 | Line of sight "bilinear samples" | The R2/R3 literature samples by linear interpolation along grid lines; half the reads | Decide the sampling model once at M2 and version it (PERF-TER-04) |

Not contradictions, but new constraints: Zstandard is experimental in Node 24 and absent from Chromium's `CompressionStream` (PERF-IO-03); Zod needs `jitless` under the renderer's policy (PERF-IO-09); `codeCache` must be requested for `app://` (PERF-BLD-02). The WebAssembly and WebGPU sections of `03-performance.md` match today's sources.

## 14. Not verified

- Any absolute timing on Electron 45, Node 24 or Node 26, or on the owner's hardware. All probes ran on Node 22.23.5.
- Whether mil-sym-ts-web runs unmodified in a worker with `OffscreenCanvas`, and whether Chromium decodes SVG via `createImageBitmap` in a worker (PERF-REN-04).
- The real single-buffer and total-buffer ceilings in Electron 45 (C7).
- How Electron keys V8 code cache entries for a custom scheme, and the start-up gain (PERF-BLD-02).
- Whether `fs.read` in Node 24 fills a `SharedArrayBuffer`-backed view without a copy (PERF-IO-04).
- deck.gl 9.4 compatibility with MapLibre 6.21 (PERF-REN-08).
- The gain of a bucket queue over a typed-array heap for this cost model (PERF-TER-10), and every WebAssembly gain in PERF-WASM-01; these are estimates.
- The cost of a JavaScript-to-WebAssembly call in current V8; I found the 2018 Firefox work and V8's 2025 post on WebAssembly inlining, but no current V8 figure for the boundary.
- Jump point search on weighted grids: I read only the abstract of the 2023 paper; the full text was not reachable.
- The Haverkort and Toma paper's experimental section (timings) could not be read; only its introduction and algorithm sections.
- A megamorphic call-target probe I wrote was inconclusive (V8 treated closures of one function as one target); the 6-shape property-access result stands.
- React Compiler build cost under Vite 8; Vitest's process isolation for `bench` files.
- Items marked [U] throughout.
- Sources disagree on WebAssembly against JavaScript speed (from "same peak" to large wins either way); the estimates in PERF-WASM-01 are mine.

## 15. Sources

All read on 9 December 2026 unless marked.

**MapLibre.** Large-data guide: https://maplibre.org/maplibre-gl-js/docs/guides/large-data/ · v5 to v6 migration: https://maplibre.org/maplibre-gl-js/docs/guides/v5-to-v6-migration-guide/ · Changelog: https://github.com/maplibre/maplibre-gl-js/blob/main/CHANGELOG.md · `geojson_source.ts`, `custom_style_layer.ts`, `worker_pool.ts`: https://github.com/maplibre/maplibre-gl-js/tree/main/src · Graphics modernisation roadmap: https://maplibre.org/roadmap/maplibre-gl-js/graphics-modernization

**V8.** Elements kinds: https://v8.dev/blog/elements-kinds · Fast properties: https://v8.dev/blog/fast-properties · Pointer compression: https://v8.dev/blog/pointer-compression · Sandbox: https://v8.dev/blog/sandbox · Mutable heap numbers: https://v8.dev/blog/mutable-heap-number · JSON.stringify: https://v8.dev/blog/json-stringify · Code caching: https://v8.dev/blog/code-caching-for-devs · Speculative optimisations for WebAssembly: https://v8.dev/blog/wasm-speculative-optimizations · 4 GB WebAssembly memory: https://v8.dev/blog/4gb-wasm-memory · Atomics wait, notify, waitAsync: https://v8.dev/features/atomics · `v8-array-buffer.h`: https://chromium.googlesource.com/v8/v8.git/+/main/include/v8-array-buffer.h

**Electron.** V8 memory cage: https://www.electronjs.org/blog/v8-memory-cage · Performance tutorial: https://www.electronjs.org/docs/latest/tutorial/performance · Fuses: https://www.electronjs.org/docs/latest/tutorial/fuses · ASAR: https://www.electronjs.org/docs/latest/tutorial/asar-archives · protocol and CustomScheme: https://www.electronjs.org/docs/latest/api/protocol , https://www.electronjs.org/docs/latest/api/structures/custom-scheme · WebPreferences: https://www.electronjs.org/docs/latest/api/structures/web-preferences · utilityProcess: https://www.electronjs.org/docs/latest/api/utility-process · contentTracing: https://www.electronjs.org/docs/latest/api/content-tracing · Command-line switches: https://www.electronjs.org/docs/latest/api/command-line-switches · Browser memory limits (last updated November 2023): https://textslashplain.com/2020/09/15/browser-memory-limits/

**Node 24.** zlib: https://nodejs.org/docs/latest-v24.x/api/zlib.html · crypto: https://nodejs.org/docs/latest-v24.x/api/crypto.html · worker_threads: https://nodejs.org/docs/latest-v24.x/api/worker_threads.html · CLI: https://nodejs.org/docs/latest-v24.x/api/cli.html · module: https://nodejs.org/docs/latest-v24.x/api/module.html · os: https://nodejs.org/docs/latest-v24.x/api/os.html

**Web platform.** MDN browser-compat-data (CompressionStream, Scheduler, Atomics, SharedArrayBuffer, WebAssembly.Memory, GPU, OffscreenCanvas): https://github.com/mdn/browser-compat-data · MDN pages for `Atomics.waitAsync`, `Atomics.pause`, `scheduler.yield`, `scheduler.postTask`, `CompressionStream`, `measureUserAgentSpecificMemory`, `content-visibility`: https://developer.mozilla.org/ · WebAssembly feature status: https://webassembly.org/features/ · Replacing a hot path with WebAssembly: https://developer.chrome.com/blog/hotpath-with-wasm

**React and UI.** React Compiler: https://react.dev/learn/react-compiler · useSyncExternalStore: https://react.dev/reference/react/useSyncExternalStore · TanStack Virtual: https://tanstack.com/virtual/latest/docs/api/virtualizer · react-window: https://github.com/bvaughn/react-window · zustand: https://github.com/pmndrs/zustand

**Libraries.** bitECS: https://github.com/NateTheGreatt/bitECS · koota: https://github.com/pmndrs/koota · flatbush, kdbush, rbush: https://github.com/mourner/flatbush , https://github.com/mourner/kdbush , https://github.com/mourner/rbush · Comlink: https://github.com/GoogleChromeLabs/comlink · deck.gl performance and MapLibre guides: https://deck.gl/docs/developer-guide/performance , https://deck.gl/docs/developer-guide/base-maps/using-with-maplibre · Zod 4 release notes and source (`jitless`): https://zod.dev/v4 , https://github.com/colinhacks/zod · tinybench: https://github.com/tinylibs/tinybench · hash-wasm: https://github.com/Daninet/hash-wasm · mil-sym-ts: https://github.com/missioncommand/mil-sym-ts · npm registry for all versions: https://registry.npmjs.org/

**Papers.** Haverkort and Toma, "A Comparison of I/O-Efficient Algorithms for Visibility Computation on Massive Grid Terrains": https://arxiv.org/abs/1810.01946 · "A data relocation approach for terrain surface analysis on multi-GPU systems" (total viewshed, skewed DEM): https://arxiv.org/abs/2003.02200 · Botea, Müller and Schaeffer, "Near Optimal Hierarchical Path-Finding": https://webdocs.cs.ualberta.ca/~mmueller/ps/hpastar.pdf · "Optimal Pathfinding on Weighted Grid Maps" (AAAI 2023, abstract only): https://ojs.aaai.org/index.php/AAAI/article/view/26458 · Fleming and others, "Hunter: Using Change Point Detection to Hunt for Performance Regressions": https://arxiv.org/abs/2301.03034

**Lower-quality source, used once and labelled.** A 2026 case study of Rust WebAssembly against TypeScript (no reproducible set-up): https://dev.to/kunal_d6a8fea2309e1571ee7/rust-wasm-vs-typescript-performance-why-the-faster-language-lost-by-25-2026-4n51

**Probes.** Eight throwaway scripts (layout, allocation, cloning and messaging, serialisation, Zod, hashing, compression, spatial indexes), run today on Node 22.23.5, 4 cores. They are not kept in the project; every number from them is marked [P].

