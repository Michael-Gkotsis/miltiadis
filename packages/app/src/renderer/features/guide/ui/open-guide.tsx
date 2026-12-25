import { useEffect, useState } from 'react';
import type { GuideDoor, GuidePlace } from '@/shared/guide-door/index.ts';
import { BesideMap } from './beside-map.tsx';
import { useGuide } from './use-guide.ts';
import { WholeWindow } from './whole-window.tsx';

/** What the whole window shows until a chapter is chosen. */
const FIRST: GuidePlace = { chapter: 'first-steps', section: null };

/** Gives the focus back to what had it before the guide opened, if it is lost with the guide. */
function useFocusBack(): void {
  useEffect(() => {
    const before = document.activeElement;
    return () => {
      // A frame later: until then the page under a guide over the whole window takes no focus.
      requestAnimationFrame(() => {
        if (document.activeElement === document.body && before instanceof HTMLElement) {
          before.focus();
        }
      });
    };
  }, []);
}

/** The open guide in one of its two shapes, which share what is searched for. */
export function OpenGuide({ door }: { readonly door: GuideDoor }) {
  const guide = useGuide(door);
  const [query, setQuery] = useState('');
  useFocusBack();
  const { mode, place, over } = guide.state;
  const shared = { guide, query, onQuery: setQuery };
  return (
    <>
      {mode === 'side' && <BesideMap {...shared} place={place} />}
      {(mode === 'whole' || over !== null) && (
        <WholeWindow {...shared} place={over ?? place ?? FIRST} />
      )}
    </>
  );
}
