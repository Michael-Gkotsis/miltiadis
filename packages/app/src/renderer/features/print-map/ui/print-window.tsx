import { sheetFormat, type PrintSettings } from '@miltiadis/domain';
import { systemName } from '@/shared/lib/index.ts';
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { Dialog } from 'react-aria-components/Dialog';
import { Heading } from 'react-aria-components/Heading';
import { Modal, ModalOverlay } from 'react-aria-components/Modal';
import { useTranslation } from 'react-i18next';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { GuideLink } from '@/shared/guide-door/index.ts';
import { Button, Callout, ProgressBar } from '@/shared/ui/index.ts';
import { planOf } from '../lib/print-plan.ts';
import { blankPage } from '../model/print-pages.ts';
import type { PrintFailure, PrintJob, PrintSession } from '../model/print-session.ts';
import { PrintPanel } from './print-panel.tsx';
import styles from './print-window.module.css';
import { SheetPreview } from './sheet-preview.tsx';

const BACK = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </svg>
);
const PRINTER = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 8V3h10v5M7 17H4V9h16v8h-3M7 14h10v7H7z" />
  </svg>
);
const FILE = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6" />
  </svg>
);

/** How far the job is, over the preview, which it stands still for. */
function Progress({ job, onStop }: { readonly job: PrintJob; readonly onStop: () => void }) {
  const { t } = useTranslation('print-map');
  const box = useRef<HTMLDivElement>(null);
  // The button that began the job is disabled now, and without a focus `Esc` would reach nothing.
  useEffect(() => {
    const before = document.activeElement;
    box.current?.querySelector('button')?.focus();
    return () => {
      if (before instanceof HTMLElement) {
        requestAnimationFrame(() => {
          before.focus();
        });
      }
    };
  }, []);
  const { action, page, pages } = job;
  const isMade = page > pages;
  const last = action === 'pdf' ? t('job.pdf') : t('job.printer');
  return (
    <div className={styles['cover']}>
      <div ref={box} className={styles['progress']}>
        <ProgressBar
          label={t('job.label')}
          value={((page - 1) / pages) * 100}
          valueText={isMade ? last : t('job.page', { page, pages })}
        />
        <Button onPress={onStop}>{t('job.stop')}</Button>
      </div>
    </div>
  );
}

function Failure({ failure }: { readonly failure: PrintFailure }) {
  const { t } = useTranslation('print-map');
  const reasons: Readonly<Partial<Record<PrintFailure, string>>> = {
    picture: t('refused.picture'),
    'page-too-full': t('refused.pageTooFull'),
    'print.no-printer': t('refused.noPrinter'),
    'print.failed': t('refused.notWritten'),
  };
  return (
    <div className={styles['failure']}>
      <Callout tone="danger" role="alert" title={t('refused.title')}>
        {reasons[failure] ?? t('refused.other')}
      </Callout>
    </div>
  );
}

const MOST_NAMED = 5;
const named = (names: readonly string[]): string =>
  names.slice(0, MOST_NAMED).join(', ') + (names.length > MOST_NAMED ? ', …' : '');

interface ContentProps {
  readonly session: PrintSession;
  readonly settings: PrintSettings;
  readonly map: MapAdapter;
  readonly mapSettings: MapSettingsStore;
}

function Content({ session, settings, map, mapSettings }: ContentProps) {
  const { t, i18n } = useTranslation('print-map');
  const { t: guide } = useTranslation('guide');
  const { job, failure, coarseDpi } = useSyncExternalStore(
    session.store.subscribe,
    session.store.getState,
  );
  const { system } = useSyncExternalStore(mapSettings.store.subscribe, mapSettings.store.getState);
  const plan = useMemo(() => planOf(settings, system), [settings, system]);
  const blank = useMemo(() => {
    const source = session.source(i18n);
    return plan === null || source === null ? null : blankPage(source, settings, plan);
  }, [session, i18n, settings, plan]);
  const leftOut = useMemo(() => plan && session.leftOut(plan), [session, plan]);
  const { paper, turn, scale, across, down } = settings;
  const sheets = across * down;
  const count = sheets === 1 ? 1 : sheets + 1;
  const isStill = job !== null || plan === null;
  return (
    <>
      <header className={styles['bar']}>
        <Button variant="ghost" icon={BACK} onPress={session.close}>
          {t('window.back')}
        </Button>
        <Heading slot="title" className={styles['title'] ?? ''}>
          {t('window.title')}
        </Heading>
        <GuideLink to="print" isInWindow>
          {guide('links.guide')}
        </GuideLink>
        <span className={styles['count']}>
          {t('window.pages', {
            count,
            sheets,
            paper: t(paper === 'a4' ? 'window.a4' : 'window.a3'),
          })}
        </span>
        <Button
          icon={PRINTER}
          isDisabled={isStill}
          onPress={() => void session.run('printer', i18n)}
        >
          {t('window.print')}
        </Button>
        <Button
          variant="primary"
          icon={FILE}
          isDisabled={isStill}
          onPress={() => void session.run('pdf', i18n)}
        >
          {t('window.savePdf')}
        </Button>
      </header>
      <div className={styles['side']} inert={job !== null}>
        <PrintPanel
          session={session}
          settings={settings}
          system={system}
          plan={{ format: sheetFormat(paper, turn), scale, across, down }}
        />
      </div>
      <div className={styles['work']}>
        {plan === null ? (
          <div className={styles['failure']}>
            <Callout tone="warning" role="status">
              {t('window.outOfGrid', { system: systemName(system, i18n.language) })}
            </Callout>
          </div>
        ) : (
          <SheetPreview
            session={session}
            map={map}
            settings={settings}
            plan={plan}
            system={system}
            blank={blank}
          />
        )}
        {failure !== null && <Failure failure={failure} />}
        {failure === null && job === null && (
          <div className={styles['failure']}>
            {leftOut !== null && leftOut.sheets.length > 0 && (
              <Callout tone="warning" role="status">
                {t('window.leftOut', { names: named(leftOut.sheets) })}
              </Callout>
            )}
            {leftOut !== null && leftOut.overview.length > 0 && (
              <Callout tone="warning" role="status">
                {t('window.leftOutOnOverview', { names: named(leftOut.overview) })}
              </Callout>
            )}
            {coarseDpi !== null && (
              <Callout tone="warning" role="status">
                {t('window.coarse', { dpi: coarseDpi })}
              </Callout>
            )}
          </div>
        )}
        {job !== null && <Progress job={job} onStop={session.stop} />}
      </div>
    </>
  );
}

export interface PrintWindowProps {
  readonly session: PrintSession;
  readonly settings: MapSettingsStore;
}

/** The print window over the whole workspace; `Esc` closes it, or first gives up the job that runs. */
export function PrintWindow({ session, settings: mapSettings }: PrintWindowProps) {
  const { i18n } = useTranslation('print-map');
  const { settings } = useSyncExternalStore(session.store.subscribe, session.store.getState);
  const map = settings === null ? null : (session.source(i18n)?.map ?? null);
  if (settings === null || map === null) return null;
  return (
    <ModalOverlay
      isOpen
      onOpenChange={() => {
        if (session.store.getState().job === null) session.close();
        else session.stop();
      }}
      className={styles['overlay'] ?? ''}
    >
      <Modal className={styles['modal'] ?? ''}>
        <Dialog className={styles['window'] ?? ''}>
          <Content session={session} settings={settings} map={map} mapSettings={mapSettings} />
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
