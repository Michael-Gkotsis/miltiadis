import { cssColor } from '@/shared/ui/index.ts';
import type { Swatch as Look } from '../lib/looks.ts';
import styles from './terrain-tools.module.css';

/** The colour and the pattern of a class, as the map fills it. */
export function Swatch({ look: { color: name, pattern, opacity = 0.6 } }: { readonly look: Look }) {
  const color = cssColor(name);
  return (
    <svg className={styles['swatch']} viewBox="0 0 16 12" aria-hidden="true">
      <rect width="16" height="12" fill={color} opacity={pattern === 'solid' ? opacity : 0.2} />
      {(pattern === 'stripes' || pattern === 'broken-stripes') && (
        <path
          d="M-2 6L4-2M0 12L10-2M6 14L17 0M12 14l6-8"
          stroke={color}
          strokeWidth="2"
          {...(pattern === 'broken-stripes' && { strokeDasharray: 4 })}
        />
      )}
      {pattern === 'dots' &&
        [3, 8, 13].flatMap((x) =>
          [3, 9].map((y) => (
            <circle key={`${String(x)}-${String(y)}`} cx={x} cy={y} r="1.6" fill={color} />
          )),
        )}
    </svg>
  );
}
