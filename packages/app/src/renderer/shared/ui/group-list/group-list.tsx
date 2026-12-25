import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { watchSize } from '../watch-size/watch-size.ts';
import styles from './group-list.module.css';
import {
  groupDropAt,
  HEADER_PX,
  inSight,
  placed,
  ROW_PX,
  rowDropAt,
  topOfRow,
  type Drop,
  type GroupOfRows,
} from './layout.ts';

export interface ListGroup extends GroupOfRows {
  /** The accessible name of its rows as a list. */
  readonly label: string;
  /** A `GroupHeader`. */
  readonly header: ReactNode;
}

export interface GroupListProps {
  /** The accessible name. */
  readonly label: string;
  readonly groups: readonly ListGroup[];
  /** The `GroupRow` of a key; asked only for the rows in sight. */
  readonly row: (key: string) => ReactNode;
  /** The row that is brought into sight whenever another one is named here. */
  readonly shownKey: string | null;
  /** A row was dragged into a group, before another of its rows or to its end. */
  readonly onMoveRow: (key: string, groupId: string, beforeKey: string | null) => void;
  /** A group was dragged before another one, or behind them all. */
  readonly onMoveGroup: (id: string, beforeId: string | null) => void;
}

/** What is taken hold of, and from where; a drag begins once the pointer has moved. */
interface Held {
  readonly of: 'row' | 'group';
  readonly key: string;
  readonly x: number;
  readonly y: number;
}

const DRAG_FROM_PX = 6;
/** So near to an edge a drag scrolls the list, by this much with each movement. */
const EDGE_PX = 28;
const SCROLL_STEP_PX = 12;

/** How far the list is scrolled and how high it is, as far as they are drawn. */
function useSight() {
  const box = useRef<HTMLDivElement>(null);
  const [sight, setSight] = useState({ scrollPx: 0, heightPx: 0 });
  useEffect(() => {
    const element = box.current;
    if (element === null) return undefined;
    const look = (): void => {
      setSight({ scrollPx: element.scrollTop, heightPx: element.clientHeight });
    };
    const stop = watchSize(element, look);
    element.addEventListener('scroll', look, { passive: true });
    return () => {
      stop();
      element.removeEventListener('scroll', look);
    };
  }, []);
  return { box, sight };
}

/**
 * Rows in groups that fold, of which only those in sight are drawn. The arrow keys go from row to row; a
 * mouse or a pen drags rows and groups. By touch a drag scrolls, so the caller offers another way to move.
 */
export function GroupList(props: GroupListProps) {
  const { label, groups, row, shownKey, onMoveRow, onMoveGroup } = props;
  const { box, sight } = useSight();
  const places = placed(groups);
  const held = useRef<Held | null>(null);
  /** A drag can end with a click on what it began on, which is then no press. */
  const wasDragged = useRef(false);
  const [drop, setDrop] = useState<Drop | null>(null);

  const topOfShown = shownKey === null ? null : topOfRow(places, shownKey);
  const isThere = topOfShown !== null;
  const bring = useRef<() => void>(() => undefined);
  useEffect(() => {
    bring.current = () => {
      const element = box.current;
      if (element === null || topOfShown === null) return;
      const { scrollTop, clientHeight } = element;
      if (topOfShown < scrollTop) element.scrollTop = topOfShown - HEADER_PX;
      else if (topOfShown + ROW_PX > scrollTop + clientHeight)
        element.scrollTop = topOfShown + ROW_PX - clientHeight;
    };
  });
  // Also once the group that held it folded is open. Its height counts as what is chosen may open a card.
  useEffect(() => {
    if (shownKey !== null && isThere) bring.current();
  }, [shownKey, isThere, sight.heightPx]);

  const take = (event: ReactPointerEvent): void => {
    if (event.button !== 0 || event.pointerType === 'touch') return;
    if (!(event.target instanceof Element) || event.target.closest('input') !== null) return;
    const found = event.target.closest<HTMLElement>('[data-row], [data-group]');
    const { row: key, group } = found?.dataset ?? {};
    const { clientX: x, clientY: y } = event;
    if (key !== undefined) held.current = { of: 'row', key, x, y };
    else if (group !== undefined && groups.some(({ id, canMove }) => id === group && canMove))
      held.current = { of: 'group', key: group, x, y };
  };
  const letGo = (isDone: boolean): void => {
    const from = held.current;
    held.current = null;
    setDrop(null);
    // The click, if there is one, comes before this; without one the next press must not be lost.
    window.setTimeout(() => {
      wasDragged.current = false;
    });
    if (!isDone || from === null || drop === null) return;
    if (drop.of === 'group') onMoveGroup(from.key, drop.beforeId);
    else onMoveRow(from.key, drop.groupId, drop.beforeKey);
  };
  const drag = (event: ReactPointerEvent): void => {
    const [from, element] = [held.current, box.current];
    if (from === null || element === null) return;
    // Let go of where the list could not hear it.
    if ((event.buttons & 1) === 0) {
      letGo(false);
      return;
    }
    if (!wasDragged.current) {
      if (Math.hypot(event.clientX - from.x, event.clientY - from.y) < DRAG_FROM_PX) return;
      wasDragged.current = true;
      element.setPointerCapture(event.pointerId);
    }
    const { top, bottom } = element.getBoundingClientRect();
    if (event.clientY < top + EDGE_PX) element.scrollTop -= SCROLL_STEP_PX;
    if (event.clientY > bottom - EDGE_PX) element.scrollTop += SCROLL_STEP_PX;
    const yPx = event.clientY - top + element.scrollTop;
    setDrop(from.of === 'row' ? rowDropAt(places, yPx) : groupDropAt(places, yPx));
  };
  /** From one row or header to the next; what is not drawn yet is brought into sight by the focus. */
  const step = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && drop !== null) letGo(false);
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    if (!(event.target instanceof HTMLElement) || !event.target.matches('[data-press]')) return;
    const all = [...(box.current?.querySelectorAll<HTMLElement>('[data-press]') ?? [])];
    const next = all[all.indexOf(event.target) + (event.key === 'ArrowDown' ? 1 : -1)];
    event.preventDefault();
    next?.focus();
  };

  return (
    <div
      ref={box}
      role="group"
      aria-label={label}
      className={styles['list']}
      data-dragging={drop !== null || undefined}
      style={
        { '--row': `${String(ROW_PX)}px`, '--header': `${String(HEADER_PX)}px` } as CSSProperties
      }
      onPointerDown={take}
      onPointerMove={drag}
      onPointerUp={() => {
        letGo(true);
      }}
      onPointerCancel={() => {
        letGo(false);
      }}
      onClickCapture={(event) => {
        if (wasDragged.current) event.stopPropagation();
      }}
      onKeyDown={step}
    >
      {places.map((place, i) => {
        const group = groups[i];
        const { first, end } = inSight(place, sight.scrollPx, sight.heightPx);
        return (
          <section key={place.id}>
            <div data-group={place.id}>{group?.header}</div>
            {place.rows.length > 0 && (
              <ul
                aria-label={group?.label}
                className={styles['rows']}
                style={{
                  height: place.rows.length * ROW_PX,
                  paddingTop: Math.min(first, end) * ROW_PX,
                }}
              >
                {place.rows.slice(first, end).map((key, at) => (
                  <li
                    key={key}
                    data-row={key}
                    aria-setsize={place.rows.length}
                    aria-posinset={first + at + 1}
                  >
                    {row(key)}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      {drop !== null && <div className={styles['drop']} style={{ top: drop.linePx }} />}
    </div>
  );
}
