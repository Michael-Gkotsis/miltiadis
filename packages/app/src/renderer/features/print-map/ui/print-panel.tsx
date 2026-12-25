import {
  MOST_SHEETS,
  plannedGroundMm,
  PRINT_SCALES,
  PRINT_TURNS,
  REFERENCE_SYSTEMS,
  type PrintSettings,
  type ReferenceSystemId,
  type SheetPlan,
} from '@miltiadis/domain';
import { useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMeasure } from '@/shared/lib/index.ts';
import { Button, Callout, RadioGroup, Select, Switch, TextField } from '@/shared/ui/index.ts';
import { isSeveral, sharedMetres } from '../lib/print-plan.ts';
import { lengthText, scaleText } from '../lib/printed-map.ts';
import type { PrintSession } from '../model/print-session.ts';
import styles from './print-window.module.css';

const MM_PER_KM = 1_000_000;
/** What "Several, to join" begins with. */
const FIRST_SEVERAL = { across: 2, down: 2 } as const;
const COUNTS = Array.from({ length: MOST_SHEETS }, (_, i) => String(i + 1));

const FIT = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M9 9h6v6H9z" />
  </svg>
);

const paperGlyph = (width: number, height: number) => (
  <svg className={styles['turn']} viewBox="0 0 24 24">
    <rect x={12 - width / 2} y={12 - height / 2} width={width} height={height} rx="1" />
  </svg>
);

function Group({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section className={styles['group']}>
      <h2 className={styles['heading']}>{title}</h2>
      {children}
    </section>
  );
}

interface PrintPanelProps {
  readonly session: PrintSession;
  readonly settings: PrintSettings;
  readonly system: ReferenceSystemId;
  /** The sheets as the settings divide them. */
  readonly plan: SheetPlan;
}

/** Everything that can be chosen of a printed map. */
export function PrintPanel({ session, settings, system, plan }: PrintPanelProps) {
  const { t, i18n } = useTranslation('print-map');
  const { isTooLarge } = useSyncExternalStore(session.store.subscribe, session.store.getState);
  const { change } = session;
  const words = { t, locale: i18n.language };
  const { widthMm, heightMm } = plannedGroundMm(plan);
  const isMany = isSeveral(settings);
  const km = (mm: number): string =>
    t('sheet.kilometres', { value: formatMeasure(i18n.language, mm / MM_PER_KM, isMany ? 1 : 2) });
  const ground = {
    ...{ width: km(widthMm), height: km(heightMm) },
    centimetre: lengthText(words, settings.scale / 100),
  };
  const countOf = (side: 'across' | 'down') => (
    <Select
      label={t(side === 'across' ? 'window.across' : 'window.down')}
      value={String(settings[side])}
      options={COUNTS.map((value) => ({
        value,
        label: t(side === 'across' ? 'window.acrossCount' : 'window.downCount', { count: value }),
      }))}
      onChange={(value) => {
        change({ [side]: Number(value) });
      }}
    />
  );
  return (
    <div className={styles['panel']}>
      <Group title={t('window.paper')}>
        <div className={styles['pair']}>
          <RadioGroup
            isBar
            label={t('window.paper')}
            value={settings.paper}
            options={[
              { value: 'a4', label: t('window.a4') },
              { value: 'a3', label: t('window.a3') },
            ]}
            onChange={(paper) => {
              change({ paper });
            }}
          />
          <RadioGroup
            isBar
            label={t('window.turn')}
            value={settings.turn}
            options={[
              ...PRINT_TURNS.map((value) => ({
                value,
                label: t(value === 'wide' ? 'window.wide' : 'window.tall'),
                picture: value === 'wide' ? paperGlyph(18, 12) : paperGlyph(12, 18),
                isLabelHidden: true,
              })),
            ]}
            onChange={(turn) => {
              change({ turn });
            }}
          />
        </div>
      </Group>
      <Group title={t('window.scale')}>
        <Select
          isLabelHidden
          label={t('window.scale')}
          value={String(settings.scale)}
          options={PRINT_SCALES.map((scale) => ({
            value: String(scale),
            label: scaleText(scale),
          }))}
          onChange={(value) => {
            const scale = PRINT_SCALES.find((each) => String(each) === value);
            if (scale !== undefined) change({ scale });
          }}
        />
        <p className={styles['note']}>{t(isMany ? 'window.together' : 'window.one', ground)}</p>
      </Group>
      <Group title={t('window.sheets')}>
        <RadioGroup
          isBar
          label={t('window.sheets')}
          value={isMany ? 'several' : 'one'}
          options={[
            { value: 'one', label: t('window.single') },
            { value: 'several', label: t('window.several') },
          ]}
          onChange={(value) => {
            change(value === 'one' ? { across: 1, down: 1 } : FIRST_SEVERAL);
          }}
        />
        {isMany && (
          <>
            <div className={styles['pair']}>
              {countOf('across')}
              {countOf('down')}
            </div>
            <p className={styles['note']}>
              {t('window.shared', { length: lengthText(words, sharedMetres(settings.scale)) })}
            </p>
          </>
        )}
        <div className={styles['pair']}>
          <Button
            icon={FIT}
            isDisabled={!session.hasDrawings(i18n)}
            onPress={() => {
              session.fitDrawings(i18n);
            }}
          >
            {t('window.fitDrawings')}
          </Button>
          <Button icon={FIT} onPress={session.fitView}>
            {t('window.fitView')}
          </Button>
        </div>
        {isTooLarge && (
          <Callout tone="warning" role="status">
            {t('window.tooLarge')}
          </Callout>
        )}
      </Group>
      <TextField
        label={t('window.name')}
        value={settings.title}
        onChange={(title) => {
          change({ title });
        }}
      />
      <Group title={t('window.onSheet')}>
        <Switch
          label={t('window.drawings')}
          isSelected={settings.drawings}
          onChange={(drawings) => {
            change({ drawings });
          }}
        />
        <Switch
          label={t('window.lighterHills')}
          description={t('window.lighterHillsFor')}
          isSelected={settings.lighterHills}
          onChange={(lighterHills) => {
            change({ lighterHills });
          }}
        />
        <Switch
          label={t('window.signs')}
          isSelected={settings.signs}
          onChange={(signs) => {
            change({ signs });
          }}
        />
        <p className={styles['note']}>
          {t('window.follows', { system: REFERENCE_SYSTEMS[system].name })}
        </p>
      </Group>
    </div>
  );
}
