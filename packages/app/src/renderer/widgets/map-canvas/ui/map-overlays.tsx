import { lazy, Suspense, useState, type FC } from 'react';
import { useCommands } from '@/shared/lib/index.ts';
import type { MapPartProps } from './part-props.ts';
import { SaidLine } from './said-line.tsx';

// Not needed until someone looks for something.
const FindBox = lazy(() =>
  import('./find-box.tsx').then((loaded) => ({ default: loaded.FindBox })),
);

/** What comes over the middle of the map for a moment: the search box, and what a key did. */
export const MapOverlays: FC<MapPartProps> = (props) => {
  const [isFinding, setIsFinding] = useState(false);
  useCommands({
    find() {
      setIsFinding(true);
      return undefined;
    },
  });
  return (
    <>
      <SaidLine />
      {isFinding && (
        <Suspense fallback={null}>
          <FindBox
            {...props}
            onClose={() => {
              setIsFinding(false);
              props.map?.focus();
            }}
          />
        </Suspense>
      )}
    </>
  );
};
