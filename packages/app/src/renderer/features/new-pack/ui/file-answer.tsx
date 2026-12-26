/**
 * What a planner says of one file, in its row of the list: what it shows, or in which coordinate system
 * its numbers are (M2 plan 1.9, T185).
 *
 * @remarks
 * Owns: the choices of a row and the systems that are offered by name.
 * Does not own: what the application makes of a file by itself (main; `../model/files.ts` for the surface).
 * Runs in: Electron renderer.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { HeightsRole, NewPackFile, Shapes } from '@/shared/api/index.ts';
import { Button, Select, TextField } from '@/shared/ui/index.ts';
import { systemOf, type FilesModel, type FilesState } from '../model/files.ts';
import styles from './new-pack.module.css';

/** The systems that planners here meet most, by their number. */
const SYSTEMS = [
  'EPSG:4326',
  'EPSG:2100',
  'EPSG:32634',
  'EPSG:32635',
  'EPSG:23034',
  'EPSG:23035',
] as const;
type System = (typeof SYSTEMS)[number];

const isNamed = (crs: string): crs is System => SYSTEMS.some((system) => system === crs);

interface AnswerProps {
  readonly model: Pick<FilesModel, 'answer'>;
  readonly file: NewPackFile;
  readonly state: FilesState;
}

/** The coordinate system of a file that does not say its own. */
function SystemAnswer({ model, file, state }: AnswerProps) {
  const { t } = useTranslation('new-pack');
  const said = state.answers[file.id]?.crs ?? null;
  const [typed, setTyped] = useState<string | null>(
    said === null || isNamed(said) ? null : said.replace('EPSG:', ''),
  );
  const names: Readonly<Record<System, string>> = {
    'EPSG:4326': t('systems.degrees'),
    'EPSG:2100': t('systems.greekGrid'),
    'EPSG:32634': t('systems.utm34'),
    'EPSG:32635': t('systems.utm35'),
    'EPSG:23034': t('systems.ed34'),
    'EPSG:23035': t('systems.ed35'),
  };
  const isAsking = file.kind === 'unusable';
  const isNumber = typed !== null && systemOf(typed) !== null;
  const none = { value: 'none', label: t('systems.choose') } as const;
  const shown = typed !== null ? 'other' : said !== null && isNamed(said) ? said : 'none';
  return (
    <>
      <Select<System | 'none' | 'other'>
        label={t('systems.label', { name: file.name })}
        isLabelHidden
        isAsking={isAsking}
        value={shown}
        onChange={(value) => {
          if (value === 'other') setTyped('');
          else if (value !== 'none') {
            setTyped(null);
            void model.answer(file.id, { crs: value });
          }
        }}
        options={[
          ...(shown === 'none' ? [none] : []),
          ...SYSTEMS.map((value) => ({ value, label: names[value] })),
          { value: 'other', label: t('systems.other') },
        ]}
      />
      {typed !== null && (
        <div className={styles['typed']}>
          <TextField label={t('systems.number')} value={typed} onChange={setTyped} />
          <Button
            isDisabled={!isNumber || state.reading !== null}
            onPress={() => {
              void model.answer(file.id, { crs: systemOf(typed) });
            }}
          >
            {t('systems.use')}
          </Button>
        </div>
      )}
    </>
  );
}

/** What shapes may show, in words. */
export function useShapeNames(): Readonly<Record<Shapes, string>> {
  const { t } = useTranslation('new-pack');
  return {
    road: t('shapes.road'),
    path: t('shapes.path'),
    water: t('shapes.water'),
    waterway: t('shapes.waterway'),
    building: t('shapes.building'),
    wood: t('shapes.wood'),
    place: t('shapes.place'),
    peak: t('shapes.peak'),
    height: t('shapes.height'),
  };
}

/** What the shapes of a file are: as the file says it, or as the planner does. */
function ShapesAnswer({
  model,
  file,
  state,
}: AnswerProps & { readonly file: Exclude<NewPackFile, { kind: 'picture' | 'drawing' }> }) {
  const { t } = useTranslation('new-pack');
  const names = useShapeNames();
  const isAsking = file.kind === 'unusable';
  const own = { value: 'file', label: isAsking ? t('shapes.choose') : t('shapes.file') } as const;
  return (
    <Select<Shapes | 'file'>
      label={t('shapes.label', { name: file.name })}
      isLabelHidden
      isAsking={isAsking}
      value={state.answers[file.id]?.shapes ?? (file.kind === 'heights' ? 'height' : 'file')}
      onChange={(value) => {
        void model.answer(file.id, { shapes: value === 'file' ? null : value });
      }}
      options={[
        ...(file.kind === 'heights' ? [] : [own]),
        ...file.mayBe.map((value) => ({ value, label: names[value] })),
      ]}
    />
  );
}

/** Whether a file with heights is the ground, what stands on it too, or only how high the trees stand. */
function RoleAnswer({
  file,
  role,
  onRole,
}: {
  readonly file: NewPackFile;
  readonly role: HeightsRole;
  readonly onRole: (id: number, role: HeightsRole) => void;
}) {
  const { t } = useTranslation('new-pack');
  return (
    <Select<HeightsRole>
      label={t('role.label', { name: file.name })}
      isLabelHidden
      value={role}
      onChange={(value) => {
        onRole(file.id, value);
      }}
      options={[
        { value: 'ground', label: t('role.ground') },
        { value: 'surface', label: t('role.surface') },
        { value: 'canopy', label: t('role.canopy') },
      ]}
    />
  );
}

/** What the files with heights show, and the way to say it; absent where only one kind of heights is taken. */
export interface Roles {
  readonly shown: ReadonlyMap<number, HeightsRole>;
  readonly onRole: (id: number, role: HeightsRole) => void;
}

/** Whether the planner says if `file` is the ground: of cells, and of points of a laser or of photographs. */
export const hasRole = ({ from }: Extract<NewPackFile, { kind: 'heights' }>): boolean =>
  from === 'cells' || from === 'laser' || from === 'laser-unmarked';

/** The choices for one file; nothing for one that says everything itself. */
export function FileAnswer({
  model,
  file,
  state,
  roles,
}: AnswerProps & { readonly roles: Roles | undefined }) {
  const isPlacedHere = (state.answers[file.id]?.crs ?? null) !== null;
  const isPlaceless = file.kind === 'unusable' && file.reason === 'no-system';
  return (
    <div className={styles['answers']}>
      {(isPlacedHere || isPlaceless) && <SystemAnswer model={model} file={file} state={state} />}
      {file.kind === 'heights' && hasRole(file) && roles !== undefined && (
        <RoleAnswer file={file} role={roles.shown.get(file.id) ?? 'ground'} onRole={roles.onRole} />
      )}
      {file.kind !== 'picture' && file.kind !== 'drawing' && file.mayBe.length > 0 && (
        <ShapesAnswer model={model} file={file} state={state} />
      )}
    </div>
  );
}
