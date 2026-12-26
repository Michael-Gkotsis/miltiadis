import type { ItemId } from '@miltiadis/domain';
import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BUILD_STEPS } from '@/shared/api/index.ts';
import { GuideLink } from '@/shared/guide-door/index.ts';
import { formatMeasure } from '@/shared/lib/index.ts';
import { Button, Callout, Dialog, TextField } from '@/shared/ui/index.ts';
import { sizeOf } from '../model/area.ts';
import {
  blankShare,
  canJoin,
  usedOf,
  type JoinModel,
  type JoinState,
} from '../model/join-packs.ts';
import type { Build } from '../model/new-pack.ts';
import { AreaPicture } from './area-picture.tsx';
import { RunningBuild } from './build-step.tsx';
import styles from './new-pack.module.css';
import { useWords } from './words.ts';

/** Joined packs bring their contours along. */
const STEPS = BUILD_STEPS.filter((step) => step !== 'contours');

/** A joined frame has corners that no pack reaches; more than this much of it is worth a warning. */
const BLANK_WARNED = 0.05;

interface StepProps {
  readonly model: JoinModel;
  readonly state: JoinState;
}

/** What the joined pack would be, as far as it is known before it is built. */
function Facts({ state }: { readonly state: JoinState }) {
  const { t, i18n } = useTranslation('join-packs');
  const { t: ofPack } = useTranslation('new-pack');
  const { bytes, kilometres } = useWords();
  const { area, estimate } = state;
  if (area === null) return null;
  const { widthM, heightM } = sizeOf(area);
  const size = estimate?.size ?? null;
  const blank = blankShare(state);
  const percent = blank === null ? null : Math.round(blank * 100);
  const heights = {
    copied: t('heights.copied'),
    converted: t('heights.converted'),
    'from-files': t('heights.fromFiles'),
  };
  const errorOf = ({ verticalErrorMm, heights: how }: NonNullable<typeof size>): string => {
    const value = formatMeasure(i18n.language, verticalErrorMm / 1000, 1);
    return how === 'converted' ? t('error.converted', { value }) : t('error.same', { value });
  };
  const rows: readonly (readonly [string, string | null])[] = [
    [
      t('fact.from'),
      size === null
        ? null
        : usedOf(state)
            .map(({ name }) => name)
            .join(', '),
    ],
    [
      t('fact.area'),
      ofPack('area.ground', { width: kilometres(widthM), height: kilometres(heightM) }),
    ],
    [t('fact.heights'), size === null ? null : heights[size.heights]],
    [t('fact.error'), size === null ? null : errorOf(size)],
    [
      t('fact.blank'),
      blank === null
        ? null
        : blank === 0
          ? t('blank.none')
          : percent === 0
            ? t('blank.little')
            : t('blank.share', { percent }),
    ],
    [t('fact.size'), size === null ? null : ofPack('area.about', { size: bytes(size.packBytes) })],
    [
      t('fact.time'),
      size === null
        ? null
        : size.seconds < 60
          ? ofPack('area.moment')
          : ofPack('area.minutes', { count: Math.round(size.seconds / 60) }),
    ],
  ];
  return (
    <dl className={styles['compared']}>
      {rows.map(([term, value]) => (
        <div key={term} className={styles['comparison']}>
          <dt>{term}</dt>
          <dd>{value ?? '…'}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Which ground the new pack covers, and what it would be. */
function JoinArea({ model, state }: StepProps) {
  const { t } = useTranslation('join-packs');
  const { view, area, picture, packs, estimate } = state;
  if (view === null || area === null) return null;
  const blank = blankShare(state) ?? 0;
  return (
    <div className={styles['columns']}>
      <div className={styles['column']}>
        <AreaPicture
          view={view}
          area={area}
          picture={picture}
          files={packs.map(({ item, box }) => ({ id: item, box, isFinest: false }))}
          label={t('picture')}
          onArea={model.setArea}
        />
        <p className={styles['muted']}>{t('hint')}</p>
        {estimate !== null && estimate.size === null && (
          <Callout tone="danger" role="status">
            {t('tooLarge')}
          </Callout>
        )}
        {estimate?.size?.used.length === 1 && (
          <Callout tone="warning" role="status">
            {t('one')}
          </Callout>
        )}
      </div>
      <div className={styles['column']}>
        <TextField
          label={t('name')}
          value={state.name}
          onChange={model.setName}
          {...(state.name.trim() === '' && estimate !== null ? { error: t('nameMissing') } : {})}
        />
        <Facts state={state} />
        {blank >= BLANK_WARNED && (
          <Callout tone="warning" role="status">
            {t('blankWarning')}
          </Callout>
        )}
        <p className={styles['muted']}>{t('order')}</p>
      </div>
    </div>
  );
}

/** A finished pack, and how far its heights are from those of the packs. */
function Joined({ name, compared }: { readonly name: string } & Extract<Build, { kind: 'built' }>) {
  const { t } = useTranslation('join-packs');
  const { t: ofPack } = useTranslation('new-pack');
  const { bytes, difference } = useWords();
  const { heights } = compared;
  const isSame = heights !== null && heights.largestMm <= 5;
  const rows = [
    [t('built.size'), bytes(compared.bytes)],
    heights !== null && [
      t('built.heights'),
      isSame
        ? t('built.same')
        : t('built.within', {
            usual: difference(heights.p95Mm),
            most: difference(heights.largestMm),
          }),
    ],
  ].filter((row) => row !== false);
  return (
    <div role="status" className={styles['column']}>
      <h3 className={styles['title']}>{ofPack('built.title', { name })}</h3>
      <p className={styles['text']}>{t('built.text')}</p>
      <dl className={styles['compared']}>
        {rows.map(([term, value]) => (
          <div key={term} className={styles['comparison']}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Why the packs were not joined. */
function useFailure({ code }: Extract<Build, { kind: 'failed' }>, { estimate }: JoinState): string {
  const { t } = useTranslation('join-packs');
  const { t: ofPack } = useTranslation('new-pack');
  const { bytes } = useWords();
  switch (code) {
    case 'no-space': {
      const size = estimate?.size ?? null;
      if (estimate === null || size === null) return t('failed.noSpaceShort');
      return t('failed.noSpace', {
        need: bytes(size.workBytes),
        free: bytes(estimate.freeBytes),
      });
    }
    case 'no-heights':
      return t('failed.noHeights');
    case 'datums-apart':
      return t('failed.datumsApart');
    case 'too-large':
      return t('tooLarge');
    case 'tools-missing':
      return ofPack('failed.toolsMissing');
    case 'busy':
      return ofPack('failed.busy');
    case 'failed':
      return ofPack('failed.failed');
  }
}

function NotJoined({
  build,
  state,
}: {
  readonly build: Extract<Build, { kind: 'failed' }>;
  readonly state: JoinState;
}) {
  const { t } = useTranslation('join-packs');
  const { t: ofPack } = useTranslation('new-pack');
  const why = useFailure(build, state);
  return (
    <>
      <h3 className={styles['title']}>{ofPack('failed.title')}</h3>
      <Callout tone="danger" role="alert">
        {why}
      </Callout>
      <p className={styles['text']}>{t('failed.kept')}</p>
      {build.details !== '' && (
        <details className={styles['details']}>
          <summary>{ofPack('failed.details')}</summary>
          <pre tabIndex={0}>{build.details}</pre>
        </details>
      )}
    </>
  );
}

export interface JoinPacksProps {
  readonly model: JoinModel;
  /** The clock that the model was made with. */
  readonly now: () => number;
  /** Opens the finished pack on the map. */
  readonly onOpenPack: (item: ItemId) => void;
}

/** The dialog "Join packs" and, while it is closed over a build, the line that says how the build stands. */
export function JoinPacks({ model, now, onOpenPack }: JoinPacksProps) {
  const { t } = useTranslation('join-packs');
  const { t: ofPack } = useTranslation('new-pack');
  const { t: guide } = useTranslation('guide');
  const { bytes } = useWords();
  const state = useSyncExternalStore(model.store.subscribe, model.store.getState);
  const { isOpen, build, name, estimate } = state;

  useEffect(() => model.connect(), [model]);

  let content: ReactNode;
  let footer: ReactNode;
  if (build === null) {
    content = <JoinArea model={model} state={state} />;
    footer = (
      <>
        <span className={styles['lead']}>
          {estimate !== null && t('free', { size: bytes(estimate.freeBytes) })}
        </span>
        <Button onPress={model.hide}>{t('cancel')}</Button>
        <Button
          variant="primary"
          isDisabled={!canJoin(state)}
          onPress={() => {
            void model.join();
          }}
        >
          {t('join')}
        </Button>
      </>
    );
  } else if (build.kind === 'running') {
    const seconds = estimate?.size?.seconds ?? 0;
    content = <RunningBuild build={build} name={name} seconds={seconds} now={now} steps={STEPS} />;
    footer = (
      <>
        <Button
          onPress={() => {
            void model.stop();
          }}
        >
          {ofPack('build.stop')}
        </Button>
        <Button onPress={model.hide}>{ofPack('build.close')}</Button>
      </>
    );
  } else if (build.kind === 'built') {
    const { item } = build;
    content = <Joined name={name} {...build} />;
    footer = (
      <>
        <Button onPress={model.hide}>{ofPack('build.close')}</Button>
        <Button
          variant="primary"
          onPress={() => {
            model.hide();
            onOpenPack(item);
          }}
        >
          {ofPack('built.open')}
        </Button>
      </>
    );
  } else {
    content = <NotJoined build={build} state={state} />;
    footer = (
      <>
        <Button onPress={model.back}>{ofPack('failed.back')}</Button>
        <Button
          variant="primary"
          onPress={() => {
            void model.join();
          }}
        >
          {ofPack('failed.retry')}
        </Button>
      </>
    );
  }
  const words = {
    running: ofPack('status.building', { name }),
    built: ofPack('status.ready', { name }),
    failed: ofPack('status.failed', { name }),
  };
  return (
    <>
      {build !== null && !isOpen && (
        <section className={styles['status']} aria-label={t('title')}>
          <span role="status" className={styles['text']}>
            {words[build.kind]}
          </span>
          <Button onPress={model.reopen}>{ofPack('status.show')}</Button>
        </section>
      )}
      <Dialog
        isOpen={isOpen}
        onOpenChange={(isNowOpen) => {
          if (!isNowOpen) model.hide();
        }}
        size={build === null ? 'large' : 'wide'}
        title={t('title')}
        headerLink={
          <GuideLink to="joinPacks" isInWindow>
            {guide('links.guide')}
          </GuideLink>
        }
        closeLabel={t('close')}
        footer={footer}
      >
        {content}
      </Dialog>
    </>
  );
}
