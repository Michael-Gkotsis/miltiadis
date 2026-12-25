import { hasFill, isWords } from '../model/kinds.ts';
import type { Measurement } from '../model/measurement.ts';
import styles from './look.module.css';
import { FillPicture, LinePicture } from './look-picture.tsx';
import { MarkerPicture } from './marker-picture.tsx';
import { GLYPHS } from './tool-glyphs.tsx';

/** How a drawing looks on the map, in the small room of its row. */
export function DrawingPicture({ drawing }: { readonly drawing: Measurement }) {
  const { kind, look, marker, paint } = drawing;
  if (marker !== null) return <MarkerPicture icon={marker.icon} paint={paint} />;
  if (kind === 'rings' || isWords(kind))
    return (
      <svg className={styles['sign']} viewBox="0 0 24 24">
        {GLYPHS[kind]}
      </svg>
    );
  return (
    <span className={styles['small']}>
      {hasFill(kind) && kind !== 'corridor' ? (
        <FillPicture fill={look.fill} paint={paint} />
      ) : (
        <LinePicture look={look} paint={paint} />
      )}
    </span>
  );
}
