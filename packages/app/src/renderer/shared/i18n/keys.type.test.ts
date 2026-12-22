import type { TFunction } from 'i18next';
import { expectTypeOf, test } from 'vitest';

test('a message key that no English file holds does not compile', { tags: ['format'] }, () => {
  expectTypeOf<TFunction>().toBeCallableWith('graphics.retry');
  expectTypeOf<TFunction<'errors'>>().toBeCallableWith('workspace.reload');
  // @ts-expect-error no file of this namespace holds the key
  expectTypeOf<TFunction>().toBeCallableWith('graphics.retyr');
  // @ts-expect-error the key is in another namespace
  expectTypeOf<TFunction<'errors'>>().toBeCallableWith('graphics.retry');
});
