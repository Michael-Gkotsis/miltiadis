/**
 * The Node `crypto` `Hasher` adapter, `sha256-node` (M0 plan 2.6, 4.1): the third SHA-256
 * implementation, for the tools and the port suite.
 *
 * @remarks
 * Owns: `sha256NodeFactory`, which wraps `crypto.createHash('sha256')` in the `Hasher` contract:
 * a finished hasher throws `InvariantError` `hash.finished` until `reset()`, as the TypeScript and
 * Wasm hashers do, instead of Node's own error.
 * Does not own: the port (`@miltiadis/domain`); the main process's adapter (the app).
 * Runs in: Node 24 and 26 only.
 *
 * @see ADR-0031 for SHA-256 behind the `Hasher` port
 */
import { createHash, type Hash } from 'node:crypto';
import { InvariantError, type Hasher, type HasherFactory } from '@miltiadis/domain';

/** A streaming SHA-256 hasher over Node `crypto`. */
class NodeHasher implements Hasher {
  #hash: Hash = createHash('sha256');
  #finished = false;

  update(bytes: Uint8Array): this {
    if (this.#finished) throw new InvariantError('hash.finished');
    this.#hash.update(bytes);
    return this;
  }

  digest(): Uint8Array {
    if (this.#finished) throw new InvariantError('hash.finished');
    this.#finished = true;
    return new Uint8Array(this.#hash.digest());
  }

  reset(): void {
    this.#hash = createHash('sha256');
    this.#finished = false;
  }
}

/** The factory of the Node `crypto` hasher, `sha256-node`. */
export const sha256NodeFactory: HasherFactory = {
  id: 'sha256-node',
  /** A new Node `crypto` hasher. */
  create: () => new NodeHasher(),
};
