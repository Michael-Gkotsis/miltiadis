import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { datumName, type PackState } from '@/entities/terrain-pack/index.ts';
import { formatMeasure } from '@/shared/lib/index.ts';
import { Button, Popover } from '@/shared/ui/index.ts';
import styles from './open-pack.module.css';

interface PackSectionProps {
  readonly pack: PackState;
  readonly onOpen: () => void;
  readonly onNewPack: () => void;
  /** Buttons under those that open and make a pack. */
  readonly actions?: ReactNode;
}

/** Which terrain pack is open, what it credits and measures heights from, and the way to another. */
export function PackSection({ pack, onOpen, onNewPack, actions }: PackSectionProps) {
  const { t, i18n } = useTranslation('open-pack');
  const headingId = useId();
  const idle = pack.status === 'opening' ? t('switcher.opening') : t('switcher.none');
  const manifest = pack.pack?.manifest;
  const km = (metres: number): string => formatMeasure(i18n.language, metres / 1000, 1);
  const objects = manifest?.analysisGrid?.objects ?? null;
  /** Parts of a joined pack may differ. */
  const heightText = (mm: number | null): string =>
    mm === null
      ? t('switcher.differs')
      : t('switcher.metres', { metres: formatMeasure(i18n.language, mm / 1000, 1) });
  const cellMm = manifest?.layers.find(({ key }) => key === 'elevation')?.sourceCellMm ?? null;
  return (
    <section className={styles['current']} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles['heading']}>
        {t('switcher.label')}
      </h3>
      <div className={styles['nameRow']}>
        <span className={styles['name']} aria-live="polite">
          {manifest?.name ?? idle}
        </span>
        {manifest !== undefined && (
          <Popover
            label={t('switcher.sources')}
            placement="top"
            trigger={<Button variant="ghost">{t('switcher.sources')}</Button>}
          >
            <div className={styles['sources']}>
              <p className={styles['detail']}>{manifest.attribution}</p>
              {objects !== null && (
                <p className={styles['detail']}>
                  {t('switcher.estimates', {
                    withHeight: objects.withHeight,
                    withFloors: objects.withFloors,
                    withTypical: objects.withTypical,
                    floor: heightText(objects.floorMm),
                    typical: heightText(objects.typicalMm),
                  })}
                  {/* Made again from the files, every building was counted once. */}
                  {manifest.joinedFrom.length > 0 &&
                    manifest.originals.length === 0 &&
                    ` ${t('switcher.estimatesJoined')}`}
                </p>
              )}
              <p className={styles['detail']}>
                {t('switcher.datum', { datum: datumName(manifest.verticalDatum, i18n.language) })}
              </p>
              {manifest.area !== null && (
                <p className={styles['detail']}>
                  {t('switcher.ofArea', {
                    part: manifest.area.part,
                    parts: manifest.area.parts,
                    name: manifest.area.name,
                  })}
                </p>
              )}
              {manifest.joinedFrom.length > 0 && (
                <p className={styles['detail']}>
                  {t('switcher.joinedFrom', {
                    names: manifest.joinedFrom.map(({ name }) => name).join(', '),
                  })}
                </p>
              )}
            </div>
          </Popover>
        )}
      </div>
      {manifest !== undefined && (
        <p className={styles['size']}>
          {[
            t('switcher.size', {
              width: km(manifest.frame.widthM),
              height: km(manifest.frame.heightM),
            }),
            ...(cellMm === null
              ? []
              : [t('switcher.cell', { metres: formatMeasure(i18n.language, cellMm / 1000, 1) })]),
          ].join(' · ')}
        </p>
      )}
      <div className={styles['open']}>
        <Button onPress={onOpen}>{t('switcher.openLabel')}</Button>
        <Button onPress={onNewPack}>{t('newPack')}</Button>
        {actions}
      </div>
    </section>
  );
}
