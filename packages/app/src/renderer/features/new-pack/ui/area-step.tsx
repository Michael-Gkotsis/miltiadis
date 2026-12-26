import { useTranslation } from 'react-i18next';
import { GuideLink } from '@/shared/guide-door/index.ts';
import { Button, Callout, Checkbox, RadioGroup, Select, TextField } from '@/shared/ui/index.ts';
import type { AreaCut, PackQuality } from '@/shared/api/index.ts';
import { around, sizeOf, type Box } from '../model/area.ts';
import { finestOf, heightsOf, landOf, unstatedOf, usableOf } from '../model/files.ts';
import {
  costOf,
  cutOf,
  cutsOf,
  groundOf,
  hasHeights,
  type NewPackModel,
  type NewPackState,
} from '../model/new-pack.ts';
import { AreaPicture, reachOf } from './area-picture.tsx';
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
  const cut = cutOf(state);
  const zones = cut === null ? [size?.utmZone] : cut.frames.map(({ utmZone }) => utmZone);
  const known = [...new Set(zones)].filter((zone) => zone !== undefined);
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
    [
      t('area.fact.zone', { count: known.length }),
      known.length === 0 ? null : t('area.zone', { zone: known.join(', ') }),
    ],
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

/** Into how many packs a large area is cut. Fewer packs have coarser heights. */
function PacksField({ model, state }: StepProps) {
  const { t } = useTranslation('new-pack');
  const cut = cutOf(state);
  if (cut === null) return null;
  const label = (each: AreaCut): string => {
    const count = each.frames.length;
    if (!each.isEveryCell) return t('area.packs.coarser', { count });
    return state.quality === 'exact'
      ? t('area.packs.every', { count })
      : t('area.packs.finest', { count });
  };
  const hasZones = new Set(cut.frames.map(({ utmZone }) => utmZone)).size > 1;
  return (
    <>
      <Select
        label={t('area.packs.label')}
        value={String(cut.sideM)}
        onChange={(sideM) => {
          model.setSide(Number(sideM));
        }}
        options={cutsOf(state).map((each) => ({ value: String(each.sideM), label: label(each) }))}
      />
      <Callout tone="info">
        {hasZones && `${t('area.packs.zones')} `}
        {t('area.packs.asOne')}
        {cut.emptyParts > 0 && ` ${t('area.packs.empty', { count: cut.emptyParts })}`}
      </Callout>
      {state.resumed !== null && (
        <Callout tone="info">
          {t('area.packs.resumed', { built: state.resumed.built, count: state.resumed.parts })}
        </Callout>
      )}
    </>
  );
}

/** How much of the files the pack keeps, and what that costs. */
function QualityFields({ model, state }: StepProps) {
  const { t } = useTranslation('new-pack');
  const { t: guide } = useTranslation('guide');
  const { bytes } = useWords();
  const size = state.estimate?.size ?? null;
  const originalBytes = cutOf(state)?.originalBytes ?? size?.originalBytes;
  const about = (quality: PackQuality) => {
    const cost = costOf({ ...state, quality, isKeepingFiles: false });
    return cost === null ? {} : { aside: t('area.about', { size: bytes(cost.packBytes) }) };
  };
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
            ...about('exact'),
          },
          {
            value: 'smaller',
            label: t('quality.smaller'),
            description: t('quality.smallerText'),
            ...about('smaller'),
          },
        ]}
      />
      <Checkbox
        label={t('quality.keep')}
        description={t('quality.keepText')}
        isSelected={state.isKeepingFiles}
        onChange={model.setKeepingFiles}
        {...(originalBytes === undefined
          ? {}
          : { aside: t('quality.more', { size: bytes(originalBytes) }) })}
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
  const cut = cutOf(state);
  return (
    <div className={styles['columns']}>
      <div className={styles['column']}>
        <AreaPicture
          view={view}
          area={area}
          picture={picture}
          files={reachOf(usableOf(files))}
          packs={cut?.frames ?? []}
          onArea={model.setArea}
        />
        <p className={styles['muted']}>
          {cut === null ? '' : `${t('area.packs.hint')} `}
          {t('area.hint', { cell: finestCell })}
        </p>
        <div className={styles['buttons']}>
          {isMixed && whole !== null && (
            <Button
              onPress={() => {
                model.setArea(whole, true);
              }}
            >
              {t('area.finest', { cell: finestCell })}
            </Button>
          )}
          {everything !== null && (
            <Button
              onPress={() => {
                model.setArea(everything, true);
              }}
            >
              {t('area.everything')}
            </Button>
          )}
        </div>
        {estimate !== null && estimate.size === null && cut === null && (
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
        <PacksField model={model} state={state} />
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
