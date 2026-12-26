/**
 * How the blocks of a chapter look (`../lib/parse.ts` says what they are).
 *
 * @remarks
 * Owns: text with its labels, keys and links, steps, lists, tables, notes, folds and the buttons that start
 * something.
 * Does not own: the pictures (`figures.tsx`) or which blocks are shown (`beside-map.tsx`, `whole-window.tsx`).
 * Runs in: Electron renderer.
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { GuideAction, GuideChapter } from '@/shared/guide-door/index.ts';
import { Button } from '@/shared/ui/index.ts';
import { ACTION_LABELS, wordsOfMark } from '../lib/marks.ts';
import type { Block, Inline, Line } from '../lib/parse.ts';
import { Figure } from './figures.tsx';
import styles from './blocks.module.css';
import type { GuideView } from './use-guide.ts';

interface PieceProps {
  readonly guide: GuideView;
  readonly piece: Inline;
}

function Mark({ guide, piece }: PieceProps & { readonly piece: Inline & { kind: 'mark' } }) {
  const words = wordsOfMark(guide.words, piece.name, piece.value);
  if (words === undefined) return null;
  if (words.look === 'key') {
    // What a hand does is said in words, which may go over two lines; a chord of keys may not.
    const isSaid = piece.name === 'press' && !words.text.includes('+');
    const look = [styles['key'], isSaid && styles['said']].filter(Boolean).join(' ');
    return <kbd className={look}>{words.text}</kbd>;
  }
  const icon = words.action === undefined ? undefined : guide.state.offers[words.action]?.icon;
  return (
    <span className={styles['label']}>
      {icon !== undefined && <span className={styles['glyph']}>{icon}</span>}
      {words.text}
    </span>
  );
}

function Piece({ guide, piece }: PieceProps) {
  switch (piece.kind) {
    case 'text':
      return piece.text;
    case 'strong':
      return <strong>{piece.text}</strong>;
    case 'code':
      return <code className={styles['code']}>{piece.text}</code>;
    case 'link': {
      const [chapter = '', section = null] = piece.to.split('/');
      return (
        <button
          type="button"
          className={styles['link']}
          onClick={() => {
            // SAFETY: a test holds every link of every chapter to a chapter that exists.
            guide.door.goTo({ chapter: chapter as GuideChapter, section });
          }}
        >
          {piece.text}
        </button>
      );
    }
    case 'mark':
      return <Mark guide={guide} piece={piece} />;
  }
}

function Text({ guide, line }: { readonly guide: GuideView; readonly line: Line }): ReactNode {
  return line.map((piece, i) => <Piece key={i} guide={guide} piece={piece} />);
}

/** The actions that put a tool in the hand; the others open a window or change the map. */
const TOOLS: readonly string[] = [
  'select',
  'distance',
  'bearing',
  'area',
  'rings',
  'text',
  'draw',
  'freehand',
  'marker',
  'sight',
  'profile',
  'view',
] satisfies readonly GuideAction[];

function Start({ guide, action }: { readonly guide: GuideView; readonly action: GuideAction }) {
  const { t } = useTranslation('guide');
  const offer = guide.state.offers[action];
  const name = wordsOfMark(guide.words, 'tool', action)?.text ?? '';
  const isTool = TOOLS.includes(action);
  const isOverWindow = guide.state.over !== null;
  const isPossible = typeof offer?.run === 'function' && !isOverWindow;
  return (
    <div className={styles['start']}>
      <Button
        variant="primary"
        isDisabled={!isPossible}
        {...(isTool ? { label: t('start.toolLabel', { name }) } : {})}
        {...(offer?.icon === undefined ? {} : { icon: offer.icon })}
        onPress={() => {
          guide.door.start(action);
        }}
      >
        {isTool ? t('start.tool') : name}
      </Button>
      {!isPossible && (
        <span className={styles['notNow']}>
          {isOverWindow ? t('start.overWindow') : t('start.notNow')}
        </span>
      )}
    </div>
  );
}

interface BlocksProps {
  readonly guide: GuideView;
  readonly blocks: readonly Block[];
}

function OneBlock({ guide, block }: { readonly guide: GuideView; readonly block: Block }) {
  const text = (line: Line) => <Text guide={guide} line={line} />;
  switch (block.kind) {
    case 'paragraph':
      return <p className={styles['text']}>{text(block.line)}</p>;
    case 'note':
      return <p className={styles['note']}>{text(block.line)}</p>;
    case 'heading':
      return <h4 className={styles['heading']}>{block.text}</h4>;
    case 'steps':
      return (
        <ol className={styles['steps']}>
          {block.items.map((item, i) => (
            <li key={i}>
              <div>{text(item)}</div>
            </li>
          ))}
        </ol>
      );
    case 'list':
      return (
        <ul className={styles['list']}>
          {block.items.map((item, i) => (
            <li key={i}>{text(item)}</li>
          ))}
        </ul>
      );
    case 'table':
      return (
        <table className={styles['table']}>
          <thead>
            <tr>
              {block.head.map((cell, i) => (
                <th key={i} scope="col">
                  {text(cell)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, i) => (
              <tr key={i}>
                {row.map((cell, column) => (
                  <td key={column}>{text(cell)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case 'fold':
      return (
        <details className={styles['fold']}>
          <summary>{block.title}</summary>
          <div className={styles['folded']}>
            <Blocks guide={guide} blocks={block.blocks} />
          </div>
        </details>
      );
    case 'start':
      // SAFETY: a test holds every button of every chapter to an action that exists.
      return Object.hasOwn(ACTION_LABELS, block.id) ? (
        <Start guide={guide} action={block.id as GuideAction} />
      ) : null;
    case 'figure':
      return <Figure id={block.id} />;
  }
}

export function Blocks({ guide, blocks }: BlocksProps): ReactNode {
  return blocks.map((block, i) => <OneBlock key={i} guide={guide} block={block} />);
}
