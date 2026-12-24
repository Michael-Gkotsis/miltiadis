/**
 * The explicit list of migration files (M0 plan 2.5, 3.7; DB-39).
 *
 * @remarks
 * Owns: the number, name and SQL text of each migration. The text is taken into the bundle at build
 * time, so the built application reads no SQL file.
 * Does not own: running one (`../migrate.ts`, the only place a script is executed). `checksums.json`
 * holds the SHA-256 of each file; a released migration is never edited, and a test compares them.
 * Runs in: the database thread.
 */
import cacheSql from './0003_cache.sql?raw';
import foundationSql from './0001_foundation.sql?raw';
import terrainSql from './0002_terrain.sql?raw';

/** Migration 1, M0: the catalogue's first tables. */
export const FOUNDATION = { version: 1, name: '0001_foundation', sql: foundationSql } as const;

/** Migration 3, M2: the accounts of the derived layers on disk. */
export const CACHE = { version: 3, name: '0003_cache', sql: cacheSql } as const;

/** Migration 2, M1: the rows of the terrain packs. */
export const TERRAIN = { version: 2, name: '0002_terrain', sql: terrainSql } as const;
