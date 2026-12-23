import { lazy, Suspense } from 'react';
import type { OpenPackProps } from '@/features/open-pack/index.ts';

const OpenPack = lazy(() =>
  import('@/features/open-pack/index.ts').then((loaded) => ({ default: loaded.OpenPack })),
);

/** The open pack's corner and dialog, loaded once the shell is up. */
export function OpenPackHost(props: OpenPackProps) {
  return (
    <Suspense fallback={null}>
      <OpenPack {...props} />
    </Suspense>
  );
}
