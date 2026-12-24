<!-- GENERATED: by `pnpm tools api-report` (packages/tools/src/docs/api-report.ts) from the built declarations. Do not edit. -->

# API report: `@miltiadis/terrain`

Every name that `@miltiadis/terrain` exports, with its declaration (STD-CMT-18). A change here is a change of the public interface.

## `@miltiadis/terrain`

No exports.

## `@miltiadis/terrain/kernels`

```ts
export declare const ABI_VERSION = 2;
export interface HeapLease {
    readonly offset: number;
    readonly bytes: number;
}
export type KernelAttachError = {
    readonly code: 'kernel.attach.layout-mismatch';
    readonly field: 'magic' | 'layoutVersion' | 'layoutHash' | 'abiVersion';
} | {
    readonly code: 'kernel.attach.no-slot';
} | {
    readonly code: 'kernel.attach.heap-base';
} | {
    readonly code: 'kernel.attach.instantiate';
};
export interface KernelExports {
    abi_version(): number;
    layout_hash(): number;
    sk_sha256_compress(ctx: number, state: number, data: number, nBlocks: number): number;
    tk_checksum_u16(ctx: number, data: number, nWords: number): number;
    tk_stack_probe(ctx: number, depth: number, seed: number): number;
    readonly __stack_pointer: {
        value: number;
    };
    readonly __heap_base: {
        readonly value: number;
    };
}
export interface KernelInstance {
    readonly workerIndex: number;
    readonly ctx: number;
    readonly exports: KernelExports;
    readonly counters: Uint32Array;
    readonly memory: WasmMemory;
}
export interface LedgerEntry {
    readonly id: string;
    readonly usedBytes: number;
    readonly limitBytes: number;
}
export declare const MEMORY_CLASSES: Readonly<Record<MemoryClass, MemorySizes>>;
export type MemoryClass = 'small' | 'target' | 'large';
export interface MemoryError {
    readonly code: 'memory.reserve';
}
export interface MemoryFacts {
    readonly totalBytes: number;
    readonly maxSharedPages: number | null;
    readonly isReservationCharged: boolean;
}
export interface MemoryLedger {
    register(id: string, read: () => Omit<LedgerEntry, 'id'>): () => void;
    report(): readonly LedgerEntry[];
}
export interface MemorySizes {
    readonly poolBlocks: number;
    readonly heapPages: number;
}
export interface ResponseLike {
    arrayBuffer(): Promise<ArrayBuffer>;
}
export declare const STATUS: {
    readonly ok: 0;
    readonly range: 1;
    readonly misaligned: 2;
    readonly countAboveLimit: 3;
};
export interface SelfTestResult {
    readonly ok: boolean;
    readonly failedStep: 'checksum' | 'sha256' | 'stack' | 'canary' | null;
    readonly ms: number;
}
export interface StackStressJob {
    readonly rounds: number;
    readonly depth: number;
    readonly seed: number;
    readonly sharedStackPointer?: number;
}
export interface StackStressResult {
    readonly mismatches: number;
    readonly canaryIntact: boolean;
    readonly statusOk: boolean;
    readonly trapped: boolean;
}
export interface WasmMemory {
    readonly buffer: ArrayBufferLike;
}
export type WasmModule = object;
export interface WorkHeap {
    allocate(bytes: number, owner: number): HeapLease | undefined;
    release(lease: HeapLease): void;
    usage(): {
        readonly usedBytes: number;
        readonly totalBytes: number;
    };
}
export declare function canaryIntact(k: KernelInstance): boolean;
export declare function checksumU16Ts(words: Uint16Array): number;
export declare function compileKernels(source: ResponseLike | Promise<ResponseLike> | Uint8Array): Promise<WasmModule>;
export declare function createMemoryLedger(): MemoryLedger;
export declare function createSmallestMemory(): WasmMemory;
export declare function createTerrainMemory(sizes: MemorySizes): Result<WasmMemory, MemoryError>;
export declare function createWorkHeap(memory: WasmMemory): WorkHeap;
export declare function defaultStackPointer(module: WasmModule, memory: WasmMemory): number;
export declare function fillShaPattern(bytes: Uint8Array): Uint8Array;
export declare function fillTestWords(words: Uint16Array): Uint16Array;
export declare const headerWord: (memory: WasmMemory, field: number) => number;
export declare function instantiateKernels(module: WasmModule, memory: WasmMemory): Result<KernelInstance, KernelAttachError>;
export declare function memoryClassFor(facts: MemoryFacts): MemoryClass;
export declare function runSelfTest(k: KernelInstance, now?: () => number): SelfTestResult;
export declare const scratchOffset: (index: number) => number;
export declare function stressStack(k: KernelInstance, job: StackStressJob): StackStressResult;
export declare const u16At: (memory: WasmMemory, offset: number, count: number) => Uint16Array;
export declare const u32At: (memory: WasmMemory, offset: number, count: number) => Uint32Array;
export declare const u8At: (memory: WasmMemory, offset: number, count: number) => Uint8Array;
```

## `@miltiadis/terrain/testing`

```ts
export declare function builtKernels(): Promise<WasmModule>;
```
