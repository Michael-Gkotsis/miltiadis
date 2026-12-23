// Deliberately breaks fsd/import-locality: a relative import that leaves its slice.
import { page } from '../../plan/index.ts';

export const other = page;
