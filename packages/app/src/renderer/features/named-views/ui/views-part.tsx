import { useState } from 'react';
import type { NamedViews } from '../model/named-views.ts';
import { NameView, type Naming } from './name-view.tsx';
import { ViewsList } from './views-list.tsx';
import styles from './views-list.module.css';

/** The views with a name, as the content of a panel. */
export function ViewsPart({ views }: { readonly views: NamedViews }) {
  const [naming, setNaming] = useState<Naming | null>(null);
  return (
    <div className={styles['part']}>
      <ViewsList views={views} onName={setNaming} />
      {naming !== null && (
        <NameView
          views={views}
          naming={naming}
          onDone={() => {
            setNaming(null);
          }}
        />
      )}
    </div>
  );
}
