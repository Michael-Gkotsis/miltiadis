import styles from './glyphs.module.css';

/** The cross of a button that closes or hides, from the design system's icon set. */
export const CLOSE_GLYPH = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

interface EyeGlyphProps {
  /** Crossed out: not shown. */
  readonly isCrossed: boolean;
}

/** An eye, for a button that shows and hides. */
export function EyeGlyph({ isCrossed }: EyeGlyphProps) {
  return (
    <svg className={styles['eye']} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2 12c3-5 6.5-7 10-7s7 2 10 7c-3 5-6.5 7-10 7s-7-2-10-7z" />
      <circle cx="12" cy="12" r="3" />
      {isCrossed && <path d="M4 3l16 18" />}
    </svg>
  );
}
