import { useEffect, useState, type FC } from 'react';
import { useCommands } from '@/shared/lib/index.ts';
import type { FindBox } from './find-box.tsx';
import type { MapPartProps } from './part-props.ts';
import { SaidLine } from './said-line.tsx';
import { useTappedBlock } from './use-tapped-block.ts';

/** What comes over the middle of the map for a moment: the search box, and what a key did or a tap found. */
export const MapOverlays: FC<MapPartProps> = (props) => {
  const [isFinding, setIsFinding] = useState(false);
  // Loaded before it is asked for, and not by `lazy`, which shows it a moment later: the box must stand
  // in the same step as the key, or the first letters typed would choose tools of the map.
  const [box, setBox] = useState<{ readonly Box: typeof FindBox } | null>(null);
  useEffect(() => {
    void import('./find-box.tsx').then((loaded) => {
      setBox({ Box: loaded.FindBox });
    });
  }, []);
  useTappedBlock(props.map, props.api);
  useCommands({
    find() {
      setIsFinding(true);
      return undefined;
    },
  });
  return (
    <>
      <SaidLine />
      {isFinding && box !== null && (
        <box.Box
          {...props}
          onClose={() => {
            setIsFinding(false);
            props.map?.focus();
          }}
        />
      )}
    </>
  );
};
