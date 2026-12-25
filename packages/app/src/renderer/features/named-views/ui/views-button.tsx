import { useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { denominatorOf } from '@/shared/lib/index.ts';
import { metresPerPixelAt } from '@/shared/map-adapter/index.ts';
import {
  Button,
  ContextMenu,
  Dialog,
  IconButton,
  List,
  ListRow,
  Popover,
  TextField,
  type ContextMenuItem,
} from '@/shared/ui/index.ts';
import { isShown, type NamedView, type NamedViews } from '../model/named-views.ts';
import styles from './views-button.module.css';

const MAP = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M9 5L3.5 7v12L9 17l6 2 5.5-2V5L15 7 9 5zM9 5v12M15 7v12" />
  </svg>
);
const MORE = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" strokeLinecap="round" />
  </svg>
);
const E8 = 100_000_000;

/** What the window for a name is open for: a view of the list, or the one on the map. */
interface Naming {
  readonly view: NamedView | null;
  readonly name: string;
}

interface ViewsButtonProps {
  readonly views: NamedViews;
}

interface ViewMenuProps extends ViewsButtonProps {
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
    ...{ id: item, label, onAction, isDisabled },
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

/** The button under the map controls, and the list of views with a name that it opens. */
export function ViewsButton({ views }: ViewsButtonProps) {
  const { t } = useTranslation('named-views');
  const list = useSyncExternalStore(views.document.store.subscribe, views.list);
  const [isOpen, setIsOpen] = useState(false);
  const [naming, setNaming] = useState<Naming | null>(null);
  // As text, so that a view that did not change is the same value.
  const presentText = useSyncExternalStore(views.onPresent, () => JSON.stringify(views.present()));
  const present = JSON.parse(presentText) as ReturnType<NamedViews['present']>;

  const name = (next: Naming): void => {
    setIsOpen(false);
    setNaming(next);
  };
  const apply = (): void => {
    if (naming === null || naming.name.trim() === '') return;
    if (naming.view === null) views.keep(naming.name);
    else views.rename(naming.view.id, naming.name);
    setNaming(null);
    setIsOpen(true);
  };
  const detailOf = ({ view: { latE8, zoomMilli, is3d } }: NamedView): string => {
    const denominator = denominatorOf(metresPerPixelAt(latE8 / E8, zoomMilli / 1000));
    return is3d ? t('raised', { denominator }) : t('flat', { denominator });
  };

  return (
    <>
      <Popover
        label={t('title')}
        placement="left"
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        trigger={<IconButton label={t('button')} words={t('buttonWords')} icon={MAP} />}
      >
        <h2 className={styles['title']}>{t('title')}</h2>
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
                      name({ view, name: view.name });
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
            name({ view: null, name: t('number', { number: String(views.nextNumber()) }) });
          }}
        >
          {t('keep')}
        </Button>
      </Popover>
      {naming !== null && (
        <Dialog
          isOpen
          onOpenChange={() => {
            setNaming(null);
          }}
          title={naming.view === null ? t('keepTitle') : t('renameTitle')}
          closeLabel={t('close')}
          footer={
            <>
              <Button
                onPress={() => {
                  setNaming(null);
                }}
              >
                {t('cancel')}
              </Button>
              <Button variant="primary" isDisabled={naming.name.trim() === ''} onPress={apply}>
                {naming.view === null ? t('save') : t('apply')}
              </Button>
            </>
          }
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              apply();
            }}
          >
            <TextField
              autoFocus
              label={t('name')}
              value={naming.name}
              onChange={(text) => {
                setNaming({ ...naming, name: text.slice(0, 200) });
              }}
            />
          </form>
        </Dialog>
      )}
    </>
  );
}
