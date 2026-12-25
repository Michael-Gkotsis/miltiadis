import { useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { denominatorOf } from '@/shared/lib/index.ts';
import { metresPerPixelAt } from '@/shared/map-adapter/index.ts';
import {
  Button,
  ContextMenu,
  IconButton,
  List,
  ListRow,
  type ContextMenuItem,
} from '@/shared/ui/index.ts';
import { isShown, type NamedView, type NamedViews } from '../model/named-views.ts';
import type { Naming } from './name-view.tsx';
import styles from './views-list.module.css';

const MORE = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" strokeLinecap="round" />
  </svg>
);
const E8 = 100_000_000;

interface ViewsListProps {
  readonly views: NamedViews;
  /** Asks for a name: for a view of the list, or, without one, for what the map shows. */
  readonly onName: (naming: Naming) => void;
}

interface ViewMenuProps extends Pick<ViewsListProps, 'views'> {
  readonly view: NamedView;
  readonly onRename: () => void;
}

/** What can be done with a view. */
function ViewMenu({ views, view, onRename }: ViewMenuProps) {
  const { t } = useTranslation('named-views');
  const box = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<{ readonly x: number; readonly y: number } | null>(null);
  const { id, name } = view;
  const list = views.list();
  const act = (item: string, label: string, onAction: () => void, isDisabled = false) => ({
    id: item,
    label,
    onAction,
    isDisabled,
  });
  const items: ContextMenuItem[] = [
    act('rename', t('rename'), onRename),
    act('put', t('put'), () => {
      views.put(id);
    }),
    act(
      'up',
      t('up'),
      () => {
        views.move(id, -1);
      },
      list[0]?.id === id,
    ),
    act(
      'down',
      t('down'),
      () => {
        views.move(id, 1);
      },
      list.at(-1)?.id === id,
    ),
    act('remove', t('remove'), () => {
      views.remove(id);
    }),
  ];
  return (
    <span ref={box}>
      <IconButton
        label={t('more', { name })}
        words={t('moreWords')}
        icon={MORE}
        onPress={() => {
          const rect = box.current?.getBoundingClientRect();
          if (rect !== undefined) setAt({ x: rect.left, y: rect.bottom });
        }}
      />
      <ContextMenu
        at={at}
        label={t('more', { name })}
        items={items}
        onClose={() => {
          setAt(null);
        }}
      />
    </span>
  );
}

/** The views with a name: a press goes to one, and the button keeps what the map shows. */
export function ViewsList({ views, onName }: ViewsListProps) {
  const { t } = useTranslation('named-views');
  const list = useSyncExternalStore(views.document.store.subscribe, views.list);
  // As text, so that a view that did not change is the same value.
  const presentText = useSyncExternalStore(views.onPresent, () => JSON.stringify(views.present()));
  const present = JSON.parse(presentText) as ReturnType<NamedViews['present']>;
  const detailOf = ({ view: { latE8, zoomMilli, is3d } }: NamedView): string => {
    const denominator = denominatorOf(metresPerPixelAt(latE8 / E8, zoomMilli / 1000));
    return is3d ? t('raised', { denominator }) : t('flat', { denominator });
  };
  return (
    <>
      {list.length === 0 ? (
        <p className={styles['note']}>{t('empty')}</p>
      ) : (
        <div className={styles['rows']}>
          <List label={t('title')}>
            {list.map((view) => (
              <ListRow
                key={view.id}
                label={view.name}
                detail={detailOf(view)}
                isSelected={isShown(view, present)}
                onPress={() => {
                  views.goTo(view.id);
                }}
              >
                <ViewMenu
                  views={views}
                  view={view}
                  onRename={() => {
                    onName({ view, name: view.name });
                  }}
                />
              </ListRow>
            ))}
          </List>
        </div>
      )}
      <Button
        variant="primary"
        isDisabled={!views.canKeep()}
        onPress={() => {
          onName({ view: null, name: t('number', { number: String(views.nextNumber()) }) });
        }}
      >
        {t('keep')}
      </Button>
    </>
  );
}
