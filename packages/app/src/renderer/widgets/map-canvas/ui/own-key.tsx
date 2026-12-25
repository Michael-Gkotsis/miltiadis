/**
 * The key of one shortcut in the list of keys, which a press changes (ADR-0087).
 *
 * @remarks
 * Owns: waiting for the new key, and what is said of one that is taken or cannot be chosen.
 * Does not own: which keys can be chosen and who has them (`shared/lib/keys/shortcuts.ts`) or keeping them
 * (`shared/config/keymap-settings.ts`).
 * Runs in: Electron renderer.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { KeymapSettings } from '@/shared/config/index.ts';
import {
  defaultKeyOf,
  holderOf,
  isChangeable,
  isPlainKey,
  ownKeyOf,
  textOfOwnKey,
  useKeymap,
  useKeyOf,
  withKey,
  type Shortcut,
} from '@/shared/lib/index.ts';
import { Button } from '@/shared/ui/index.ts';
import styles from './shortcuts-help.module.css';

interface OwnKeyProps {
  readonly shortcut: Shortcut;
  readonly names: Readonly<Record<Shortcut, string>>;
  readonly settings: KeymapSettings;
}

const HELD_KEYS: readonly string[] = ['Shift', 'Control', 'Alt', 'AltGraph', 'Meta'];

/** What came of the key that was pressed; `null` while none was. */
type Asked = { readonly key: string; readonly holder: Shortcut } | 'refused' | 'plain' | null;

export function OwnKey({ shortcut, names, settings }: OwnKeyProps) {
  const { t } = useTranslation('map-canvas');
  const { own, hasLetters } = useKeymap();
  const keyOf = useKeyOf();
  const [isListening, setIsListening] = useState(false);
  const [asked, setAsked] = useState<Asked>(null);
  const row = useRef<HTMLDivElement>(null);
  /** The button that is pressed goes away with what it did: the focus stays in this row. */
  const focusKey = (): void => {
    row.current?.querySelector<HTMLElement>('[data-own-key] button')?.focus();
  };

  useEffect(() => {
    if (!isListening) return undefined;
    const stop = (): void => {
      setIsListening(false);
      setAsked(null);
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Tab') {
        // To the button that swaps, or on in the list.
        return;
      }
      const isOnSwap =
        event.target instanceof Element && event.target.closest('[data-swap]') !== null;
      if (isOnSwap && (event.key === 'Enter' || event.key === ' ')) return;
      // Before the dialog, which `Esc` would close.
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat || HELD_KEYS.includes(event.key)) return;
      if (event.key === 'Escape') {
        focusKey();
        stop();
        return;
      }
      const key = ownKeyOf(event);
      if (key === null) {
        setAsked('refused');
        return;
      }
      if (!hasLetters && isPlainKey(key)) {
        setAsked('plain');
        return;
      }
      const holder = holderOf(own, shortcut, key);
      if (holder !== undefined) {
        setAsked({ key, holder });
        return;
      }
      settings.setOwn(withKey(own, shortcut, key));
      stop();
    };
    const onLeave = (event: FocusEvent | PointerEvent): void => {
      if (event.target instanceof Node && row.current?.contains(event.target) !== true) stop();
    };
    const listening = new AbortController();
    const options = { capture: true, signal: listening.signal };
    window.addEventListener('keydown', onKey, options);
    window.addEventListener('focusin', onLeave, options);
    window.addEventListener('pointerdown', onLeave, options);
    return () => {
      listening.abort();
    };
  }, [isListening, own, hasLetters, shortcut, settings]);

  const first = defaultKeyOf(shortcut);
  const isOwn = own[shortcut] !== undefined && first !== undefined;
  const text = keyOf(shortcut) ?? t('ownKeys.off');
  const taken = typeof asked === 'string' ? null : asked;
  const canSwap = taken !== null && isChangeable(taken.holder);
  const said = ((): string => {
    if (asked === 'refused') return t('ownKeys.refused');
    if (asked === 'plain') return t('ownKeys.plain');
    if (taken === null) return '';
    const words = { key: textOfOwnKey(taken.key), name: names[taken.holder] };
    return canSwap ? t('ownKeys.taken', words) : t('ownKeys.fixed', words);
  })();
  return (
    <div ref={row} className={styles['own']}>
      <span className={styles['choice']}>
        {isOwn && !isListening && (
          <Button
            variant="ghost"
            onPress={() => {
              focusKey();
              settings.setOwn(withKey(own, shortcut, first));
            }}
          >
            {t('ownKeys.back', { key: textOfOwnKey(first) })}
          </Button>
        )}
        <span data-own-key="">
          <Button
            label={
              isListening
                ? t('ownKeys.listeningFor', { name: names[shortcut] })
                : t('ownKeys.change', { name: names[shortcut], key: text })
            }
            isPressed={isListening}
            onPress={() => {
              setAsked(null);
              setIsListening(!isListening);
            }}
          >
            {isListening ? t('ownKeys.listening') : text}
          </Button>
        </span>
        {canSwap && (
          <span data-swap="">
            <Button
              onPress={() => {
                focusKey();
                settings.setOwn(withKey(own, shortcut, taken.key));
                setIsListening(false);
                setAsked(null);
              }}
            >
              {t('ownKeys.swap')}
            </Button>
          </span>
        )}
      </span>
      <span role="status" className={styles['said']}>
        {said}
      </span>
    </div>
  );
}
