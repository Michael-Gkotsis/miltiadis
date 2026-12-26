import { useTranslation } from 'react-i18next';
import { GuideLink } from '@/shared/guide-door/index.ts';
import { Button, Callout, Checkbox, RadioGroup, TextField } from '@/shared/ui/index.ts';
import { around, fitting, sizeOf, type Box } from '../model/area.ts';
import { finestOf, heightsOf, landOf, unstatedOf, usableOf } from '../model/files.ts';
import {
  costOf,
  groundOf,
  hasHeights,
  type NewPackModel,
  type NewPackState,
} from '../model/new-pack.ts';
import { AreaPicture } from './area-picture.tsx';
import { BuildingHeights } from './building-heights.tsx';
import { DatumField, ErrorField, SourceFields } from './heights-fields.tsx';
import styles from './new-pack.module.css';
import { useWords } from './words.ts';

interface StepProps {
  readonly model: NewPackModel;
  readonly state: NewPackState;
}

/** What a pack of this area is, as far as it is known before the build. */
function Facts({ state, area }: { readonly state: NewPackState; readonly area: Box }) {
  const { t } = useTranslation('new-pack');
  const { bytes, cell, kilometres } = useWords();
  const { widthM, heightM } = sizeOf(area);
  const { estimate } = state;
  const size = estimate?.size ?? null;
  const cost = costOf(state);
  const [finest] = heightsOf(landOf(state.files, state.roles));
  const rows: readonly (readonly [string, string | null])[] = [
    [
      t('area.fact.area'),
      t('area.ground', { width: kilometres(widthM), height: kilometres(heightM) }),
    ],
    [
      t('area.fact.cell'),
      finest === undefined ? null : t('area.metres', { value: cell(finest.cellMm) }),
    ],
    [t('area.fact.zone'), size === null ? null : t('area.zone', { zone: String(size.utmZone) })],
    [t('area.fact.size'), cost === null ? null : t('area.about', { size: bytes(cost.packBytes) })],
    [t('area.fact.free'), estimate === null ? null : bytes(estimate.freeBytes)],
    [
      t('area.fact.time'),
      cost === null
        ? null
        : cost.seconds < 60
          ? t('area.moment')
          : t('area.minutes', { count: Math.round(cost.seconds / 60) }),
    ],
  ];
  return (
    <dl className={styles['facts']}>
      {rows.map(([term, value]) => (
        <div key={term} className={styles['fact']}>
          <dt>{term}</dt>
          <dd>{value ?? '…'}</dd>
        </div>
      ))}
    </dl>
  );
}

/** How much of the files the pack keeps, and what that costs. */
function QualityFields({ model, state }: StepProps) {
  const { t } = useTranslation('new-pack');
  const { t: guide } = useTranslation('guide');
  const { bytes } = useWords();
  const size = state.estimate?.size ?? null;
  const about = (amount: number | undefined) =>
    amount === undefined ? {} : { aside: t('area.about', { size: bytes(amount) }) };
  return (
    <>
      <RadioGroup
        label={t('quality.label')}
        isFramed
        value={state.quality}
        onChange={model.setQuality}
        options={[
          {
            value: 'exact',
            label: t('quality.exact'),
            description: t('quality.exactText'),
            ...about(size?.exact.packBytes),
          },
          {
            value: 'smaller',
            label: t('quality.smaller'),
            description: t('quality.smallerText'),
            ...about(size?.smaller.packBytes),
          },
        ]}
      />
      <Checkbox
        label={t('quality.keep')}
        description={t('quality.keepText')}
        isSelected={state.isKeepingFiles}
        onChange={model.setKeepingFiles}
        {...(size === null
          ? {}
          : { aside: t('quality.more', { size: bytes(size.originalBytes) }) })}
      />
      <div>
        <GuideLink to="quality" isInWindow>
          {guide('links.quality')}
        </GuideLink>
      </div>
    </>
  );
}

/** Step 2: which ground the pack covers and what is said of it. */
export function AreaStep({
  model,
  state,
  onSources,
}: StepProps & { readonly onSources: () => void }) {
  const { t } = useTranslation('new-pack');
  const { cell } = useWords();
  const { files, view, area, picture, estimate } = state;
  const land = landOf(files, state.roles);
  const [finest] = heightsOf(land);
  if (view === null || area === null || finest === undefined) return null;
  const everything = around(heightsOf(land).map(({ box }) => box));
  const whole = around(finestOf(land).map(({ box }) => box));
  const isMixed = finestOf(land).length < heightsOf(land).length;
  const unstated = unstatedOf(files).length;
  const finestCell = cell(finest.cellMm);
  return (
    <div className={styles['columns']}>
      <div className={styles['column']}>
        <AreaPicture
          view={view}
          area={area}
          picture={picture}
          files={usableOf(files)}
          finestCellMm={finest.cellMm}
          onArea={model.setArea}
        />
        <p className={styles['muted']}>{t('area.hint', { cell: finestCell })}</p>
        <div className={styles['buttons']}>
          {isMixed && whole !== null && (
            <Button
              onPress={() => {
                model.setArea(fitting(whole), true);
              }}
            >
              {t('area.finest', { cell: finestCell })}
            </Button>
          )}
          {everything !== null && (
            <Button
              onPress={() => {
                model.setArea(fitting(everything), true);
              }}
            >
              {t('area.everything')}
            </Button>
          )}
        </div>
        {estimate !== null && estimate.size === null && (
          <Callout tone="danger" role="status">
            {hasHeights(state) ? t('area.tooLarge') : t('area.noHeights')}
          </Callout>
        )}
        <Facts state={state} area={area} />
      </div>
      <div className={styles['column']}>
        <TextField
          label={t('area.name')}
          value={state.name}
          onChange={model.setName}
          {...(state.name.trim() === '' ? { error: t('area.nameMissing') } : {})}
        />
        <DatumField files={land} datum={state.datum} onChange={model.setDatum} />
        <ErrorField
          files={groundOf(state)}
          verticalError={state.verticalError}
          onChange={model.setVerticalError}
        />
        <BuildingHeights model={model} state={state} />
        <QualityFields model={model} state={state} />
        <div className={styles['sources']}>
          <Button onPress={onSources}>
            <span>{t('area.sources')}</span>
            <span className={styles['muted']}>
              {unstated > 0
                ? t('area.toCheck', { count: unstated })
                : t('area.sourceCount', { count: usableOf(files).length })}
            </span>
          </Button>
        </div>
      </div>
    </div>
  );
}

/** The origin of each file, to be corrected before it goes into the pack. */
export function Sources({ model, state }: StepProps) {
  const { t } = useTranslation('new-pack');
  return (
    <>
      <p className={styles['muted']}>{t('sources.intro')}</p>
      {usableOf(state.files).map(({ id, name, source }) => (
        <section key={id} className={styles['source']} aria-label={name}>
          <h3 className={styles['fileName']}>{name}</h3>
          <SourceFields
            source={source}
            onChange={(changed) => {
              model.setSource(id, changed);
            }}
          />
        </section>
      ))}
    </>
  );
}
