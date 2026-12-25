import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCommands } from '@/shared/lib/index.ts';
import type { NamedViews } from '../model/named-views.ts';
import { NameView, type Naming } from './name-view.tsx';
import { ViewsList } from './views-list.tsx';
import styles from './views-list.module.css';

interface ViewsPartProps {
  readonly views: NamedViews;
  /** Its panel is open; closed, only its keys and the window for a name are there. */
  readonly isOpen: boolean;
}

/** The views with a name, as the content of a panel, and their keys. */
export function ViewsPart({ views, isOpen }: ViewsPartProps) {
  const { t } = useTranslation('named-views');
  const [naming, setNaming] = useState<Naming | null>(null);
  useCommands({
    keepView() {
      if (!views.canKeep()) return t('said.full');
      setNaming({ view: null, name: t('number', { number: String(views.nextNumber()) }) });
      return undefined;
    },
    goToView(digit) {
      const list = views.list();
      // From the search box, without a digit, it is the first.
      const view = list[Math.max(1, digit) - 1];
      if (view === undefined) {
        return list.length === 0 ? t('said.none') : t('said.noSuch', { number: String(digit) });
      }
      views.goTo(view.id);
      return view.name;
    },
  });
  return (
    <div className={styles['part']}>
      {isOpen && <ViewsList views={views} onName={setNaming} />}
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
