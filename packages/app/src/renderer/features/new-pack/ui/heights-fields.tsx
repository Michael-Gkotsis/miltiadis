import { useTranslation } from 'react-i18next';
import type { NewPackFile } from '@/shared/api/index.ts';
import { GuideLink } from '@/shared/guide-door/index.ts';
import { Callout, Select, TextField } from '@/shared/ui/index.ts';
import { DATUMS, errorMm, heightsOf, type Datum, type Source } from '../model/files.ts';
import { useWords } from './words.ts';

/** From where heights are measured: asked only when a file does not say it. */
export function DatumField({
  files,
  datum,
  onChange,
}: {
  readonly files: readonly NewPackFile[];
  readonly datum: Datum;
  readonly onChange: (datum: Datum) => void;
}) {
  const { t } = useTranslation('new-pack');
  const { t: guide } = useTranslation('guide');
  const silent = heightsOf(files).filter(({ verticalDatum }) => verticalDatum === null);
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
        value={datum}
        onChange={onChange}
        options={DATUMS.map((value) => ({ value, label: labels[value] }))}
      />
      <Callout tone="warning">
        {t('area.ask', { names: shown.join(', '), count: names.length })}
      </Callout>
      <div>
        <GuideLink to="heightsFrom" isInWindow>
          {guide('links.heightsFrom')}
        </GuideLink>
      </div>
    </>
  );
}

/** The vertical error of the finest heights. */
export function ErrorField({
  files,
  verticalError,
  onChange,
}: {
  readonly files: readonly NewPackFile[];
  /** In metres, as it is typed. */
  readonly verticalError: string;
  readonly onChange: (text: string) => void;
}) {
  const { t } = useTranslation('new-pack');
  const { cell } = useWords();
  const [finest] = heightsOf(files);
  if (finest === undefined) return null;
  const typed = errorMm(verticalError);
  const isStated = finest.verticalErrorMm !== null && finest.verticalErrorMm === typed;
  return (
    <TextField
      label={t('area.error')}
      value={verticalError}
      onChange={onChange}
      {...(typed === null
        ? { error: t('area.errorInvalid') }
        : {
            description: isStated
              ? t('area.errorPublished', { name: finest.name })
              : finest.foundErrorMm !== null && finest.foundErrorMm === typed
                ? t('area.errorFound', { name: finest.name })
                : t('area.errorLikely', { cell: cell(finest.cellMm) }),
          })}
    />
  );
}

/** What a pack says about the origin of a file. */
export function SourceFields({
  source,
  onChange,
}: {
  readonly source: Source;
  readonly onChange: (source: Source) => void;
}) {
  const { t } = useTranslation('new-pack');
  return (
    <>
      <TextField
        label={t('sources.name')}
        value={source.title}
        onChange={(title) => {
          onChange({ ...source, title: title.slice(0, 200) });
        }}
      />
      <TextField
        label={t('sources.licence')}
        value={source.licence}
        onChange={(licence) => {
          onChange({ ...source, licence: licence.slice(0, 120) });
        }}
      />
      <TextField
        label={t('sources.attribution')}
        value={source.attribution}
        onChange={(attribution) => {
          onChange({ ...source, attribution: attribution.slice(0, 300) });
        }}
      />
    </>
  );
}
