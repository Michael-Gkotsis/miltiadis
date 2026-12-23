// @path packages/app/src/renderer/widgets/example/ui/example.tsx
// Fixture of the React hooks and compiler rules (STD-REACT-01).
import { useEffect, useRef, useState } from 'react';

export function HookInCondition({ on }: { readonly on: boolean }) {
  if (on) {
    // @fails react-hooks/rules-of-hooks
    useState(0);
  }
  return null;
}

export function MissingDependency({ name }: { readonly name: string }) {
  useEffect(() => {
    document.title = name;
    // @fails react-hooks/exhaustive-deps
  }, []);
  return null;
}

export function RefReadInRender() {
  const box = useRef(0);
  // @fails react-hooks/refs
  return <p>{box.current}</p>;
}

export function StateSetInRender() {
  const [count, setCount] = useState(0);
  // @fails react-hooks/set-state-in-render
  setCount(count + 1);
  return <p>{count}</p>;
}

export function Fine({ name }: { readonly name: string }) {
  useEffect(() => {
    document.title = name;
  }, [name]);
  return <p>{name}</p>;
}
