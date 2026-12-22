// Deliberately breaks fsd/forbidden-imports: a widget may not import from a page.
import { page } from '@/pages/plan/index.ts';

export const canvas = page;
