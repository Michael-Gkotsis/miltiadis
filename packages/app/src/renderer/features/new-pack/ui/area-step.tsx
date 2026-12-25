import { useTranslation } from 'react-i18next';
import { Button, Callout, Select, TextField } from '@/shared/ui/index.ts';
import { around, fitting, sizeOf, type Box } from '../model/area.ts';
import {
  DATUMS,
  errorMm,
  finestOf,
  hasHeights,
  heightsOf,
  unstatedOf,
  usableOf,
  type Datum,
  type NewPackModel,
  type NewPackState,
} from '../model/new-pack.ts';
import { AreaPicture } from './area-picture.tsx';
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
  const [finest] = heightsOf(state.files);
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
    [t('area.fact.size'), size === null ? null : t('area.about', { size: bytes(size.packBytes) })],
    [t('area.fact.free'), estimate === null ? null : bytes(estimate.freeBytes)],
    [
      t('area.fact.time'),
      size === null
        ? null
        : size.seconds < 60
          ? t('area.moment')
          : t('area.minutes', { count: Math.round(size.seconds / 60) }),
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

/** From where heights are measured: asked only when a file does not say it. */
function DatumField({ model, state }: StepProps) {
  const { t } = useTranslation('new-pack');
  const silent = heightsOf(state.files).filter(({ verticalDatum }) => verticalDatum === null);
  const labels: Readonly<Record<Datum, string>> = {
    'EPSG:5714': t('datums.msl'),
    'EPSG:5716': t('datums.piraeus'),
    'EPSG:3855': t('datums.egm2008'),
    'EPSG:5773': t('datums.egm96'),
    'EPSG:5621': t('datums.evrf'),
    'WGS84-ellipsoid': t('datums.ellipsoid'),
  };
  if (silent.length === 0) return null;
  const names = silent.map(({ name }) => name);
  const shown = names.length > 3 ? [...names.slice(0, 3), '…'] : names;
  return (
    <>
      <Select
        label={t('area.datum')}
        value={state.datum}
        onChange={model.setDatum}
        options={DATUMS.map((value) => ({ value, label: labels[value] }))}
      />
      <Callout tone="warning">
        {t('area.ask', { names: shown.join(', '), count: names.length })}
      </Callout>
    </>
  );
}

function ErrorField({ model, state }: StepProps) {
  const { t } = useTranslation('new-pack');
  const { cell } = useWords();
  const [finest] = heightsOf(state.files);
  if (finest === undefined) return null;
  const typed = errorMm(state.verticalError);
  const isStated = finest.verticalErrorMm !== null && finest.verticalErrorMm === typed;
  return (
    <TextField
      label={t('area.error')}
      value={state.verticalError}
      onChange={model.setVerticalError}
      {...(typed === null
        ? { error: t('area.errorInvalid') }
        : {
            description: isStated
              ? t('area.errorPublished', { name: finest.name })
              : t('area.errorLikely', { cell: cell(finest.cellMm) }),
          })}
    />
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
  const [finest] = heightsOf(files);
  if (view === null || area === null || finest === undefined) return null;
  const everything = around(heightsOf(files).map(({ box }) => box));
  const whole = around(finestOf(files).map(({ box }) => box));
  const isMixed = finestOf(files).length < heightsOf(files).length;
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
      </div>
      <div className={styles['column']}>
        <TextField
          label={t('area.name')}
          value={state.name}
          onChange={model.setName}
          {...(state.name.trim() === '' ? { error: t('area.nameMissing') } : {})}
        />
        <DatumField model={model} state={state} />
        <ErrorField model={model} state={state} />
        <Facts state={state} area={area} />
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
          <TextField
            label={t('sources.name')}
            value={source.title}
            onChange={(title) => {
              model.setSource(id, { ...source, title: title.slice(0, 200) });
            }}
          />
          <TextField
            label={t('sources.licence')}
            value={source.licence}
            onChange={(licence) => {
              model.setSource(id, { ...source, licence: licence.slice(0, 120) });
            }}
          />
          <TextField
            label={t('sources.attribution')}
            value={source.attribution}
            onChange={(attribution) => {
              model.setSource(id, { ...source, attribution: attribution.slice(0, 300) });
            }}
          />
        </section>
      ))}
    </>
  );
}
