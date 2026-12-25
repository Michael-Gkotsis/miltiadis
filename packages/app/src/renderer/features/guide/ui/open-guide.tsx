import { useState } from 'react';
import type { GuideDoor } from '@/shared/guide-door/index.ts';
import { BesideMap } from './beside-map.tsx';
import { useGuide } from './use-guide.ts';
import { WholeWindow } from './whole-window.tsx';

/** The open guide in one of its two shapes, which share what is searched for. */
export function OpenGuide({ door }: { readonly door: GuideDoor }) {
  const guide = useGuide(door);
  const [query, setQuery] = useState('');
  const Shape = guide.state.mode === 'whole' ? WholeWindow : BesideMap;
  return <Shape guide={guide} query={query} onQuery={setQuery} />;
}
