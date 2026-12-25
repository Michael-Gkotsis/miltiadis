import { useEffect, useState } from 'react';
import type { Size } from '../lib/preview-fit.ts';

/** The size of an element as it is now; null until it is known. */
export function useRoom(element: HTMLElement | null): Size | null {
  const [size, setSize] = useState<Size | null>(null);
  useEffect(() => {
    if (element === null) return undefined;
    const watching = new ResizeObserver(() => {
      setSize({ width: element.clientWidth, height: element.clientHeight });
    });
    watching.observe(element);
    return () => {
      watching.disconnect();
    };
  }, [element]);
  return size;
}
