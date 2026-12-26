import type { PackStatus, PackSummary } from '@miltiadis/domain';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMeasure } from '@/shared/lib/index.ts';
import { datumName } from '../lib/datum-name.ts';
import { extentOnGround, sizeInUnits } from '../lib/pack-figures.ts';
import styles from './pack-card.module.css';

/**
 * `open`: this item is on the map. `copy`: another item with the same content is. `overview`: it lies under the
 * packs, and nobody opens it to work in.
 */
export type PackRelation = 'open' | 'copy' | 'overview' | null;

export interface PackCardProps {
  readonly pack: PackSummary;
  readonly relation: PackRelation;
  /** The buttons that act on the pack. */
  readonly action: ReactNode;
}

/** Why a pack of this status cannot be opened; `null` for one that can. */
function useReason(status: PackStatus): string | null {
  const { t } = useTranslation('terrain-pack');
  switch (status) {
    case 'ok':
      return null;
    case 'missing':
      return t('reason.missing');
    case 'invalid':
      return t('reason.invalid');
    case 'newer_schema':
      return t('reason.newer');
  }
}

/**
 * The word for the state of a row: why it cannot be opened, or that it is on the map; `null` for a
 * pack that there is nothing to say of.
 */
export function usePackState(status: PackStatus, relation: PackRelation): string | null {
  const { t } = useTranslation('terrain-pack');
  switch (status) {
    case 'missing':
      return t('chip.missing');
    case 'invalid':
      return t('chip.invalid');
    case 'newer_schema':
      return t('chip.newer');
    case 'ok':
      if (relation === 'open') return t('chip.open');
      if (relation === 'overview') return t('chip.overview');
      return relation === 'copy' ? t('chip.copy') : null;
  }
}

/** A pack of the library: what is known of it, and why it cannot be opened when it cannot. */
export function PackCard({ pack, relation, action }: PackCardProps) {
  const { t, i18n } = useTranslation('terrain-pack');
  const locale = i18n.language;
  const reason = useReason(pack.status);
  const state = usePackState(pack.status, relation);
  const ground = pack.extent === null ? null : extentOnGround(pack.extent);
  const size = sizeInUnits(pack.bytes);
  const km = (metres: number): string => formatMeasure(locale, metres / 1000, 1);
  const cellM = pack.finestCellMm === null ? null : pack.finestCellMm / 1000;

  // Each fact that the manifest gave; a pack this application cannot read has almost none.
  const facts: readonly (readonly [string, string | null])[] = [
    [
      t('fact.extent'),
      ground === null
        ? null
        : t('extent', { width: km(ground.widthM), height: km(ground.heightM) }),
    ],
    [t('fact.zone'), pack.utmZone === null ? null : t('zone', { zone: String(pack.utmZone) })],
    [
      t('fact.cell'),
      cellM === null
        ? null
        : t('metres', { metres: formatMeasure(locale, cellM, Number.isInteger(cellM) ? 0 : 1) }),
    ],
    [
      t('fact.datum'),
      pack.verticalDatum === null ? null : datumName(pack.verticalDatum, i18n.language),
    ],
    [t('fact.licence'), pack.licence],
    [
      t('fact.size'),
      pack.bytes === 0
        ? null
        : t('size', { value: formatMeasure(locale, size.value, 1), unit: size.unit }),
    ],
  ];

  return (
    <article className={styles['card']} aria-label={pack.name}>
      <div className={styles['head']}>
        <h4 className={styles['name']}>{pack.name}</h4>
        {state !== null && (
          <span className={`${styles['chip'] ?? ''} ${styles[pack.status] ?? ''}`}>{state}</span>
        )}
      </div>
      <dl className={styles['facts']}>
        {facts.map(
          ([term, value]) =>
            value !== null && (
              <div key={term} className={styles['fact']}>
                <dt>{term}</dt>
                <dd>{value}</dd>
              </div>
            ),
        )}
      </dl>
      {reason !== null && <p className={styles['reason']}>{reason}</p>}
      <div className={styles['action']}>{action}</div>
    </article>
  );
}
