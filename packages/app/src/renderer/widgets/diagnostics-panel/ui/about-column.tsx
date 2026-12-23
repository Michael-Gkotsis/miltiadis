import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { Api } from '@/shared/api/index.ts';
import type { OverlaySetting } from '@/shared/config/index.ts';
import type { KernelStatus } from '@/shared/kernels/index.ts';
import { formatCount } from '@/shared/lib/index.ts';
import { Switch } from '@/shared/ui/index.ts';
import styles from './diagnostics-dialog.module.css';
import { LOCK } from './glyphs.tsx';

type BuildInfo = Extract<
  Awaited<ReturnType<Api['app']['getBuildInfo']>>,
  { readonly ok: true }
>['value'];

/** The build and computer facts; `null` until main has answered. */
function useBuildInfo(app: Api['app']): BuildInfo | null {
  const [info, setInfo] = useState<BuildInfo | null>(null);
  useEffect(() => {
    void app.getBuildInfo().then((reply) => {
      if (reply.ok) setInfo(reply.value);
    });
  }, [app]);
  return info;
}

/** The first and last digits of a digest, enough to compare by eye. */
const short = (digest: string): string => `${digest.slice(0, 4)}…${digest.slice(-3)}`;

/** Seven digits of a commit, with the mark of a changed tree kept. */
const shortCommit = (commit: string): string =>
  `${commit.slice(0, 7)}${commit.endsWith('-dirty') ? '-dirty' : ''}`;

interface AboutColumnProps {
  readonly app: Api['app'];
  readonly overlay: OverlaySetting;
  readonly kernels: KernelStatus;
  /** What the last export came to; empty when there is nothing to say. */
  readonly exportLine: string;
}

export function AboutColumn({ app, overlay, kernels, exportLine }: AboutColumnProps) {
  const { t, i18n } = useTranslation('diagnostics-panel');
  const info = useBuildInfo(app);
  const isOverlayShown = useSyncExternalStore(
    overlay.store.subscribe,
    () => overlay.store.getState().isShown,
  );
  const fuses = Object.values(info?.fuses ?? {});
  const on = fuses.filter(Boolean).length;
  const rows: readonly (readonly [string, string])[] = [
    [
      t('about.version'),
      info === null
        ? ''
        : t('about.versionValue', { version: info.appVersion, commit: shortCommit(info.commit) }),
    ],
    [
      t('about.runtime'),
      info === null
        ? ''
        : t('about.runtimeValue', {
            electron: info.runtime.electron,
            chromium: info.runtime.chromium.split('.', 1)[0],
            node: info.runtime.node.split('.', 2).join('.'),
          }),
    ],
    [
      t('about.kernels'),
      info === null
        ? ''
        : t('about.kernelsValue', { hash: short(info.kernels.sha256), selfTest: kernels }),
    ],
    [
      t('about.database'),
      info === null
        ? ''
        : info.catalogueVersion === null
          ? t('about.databaseClosed', { sqlite: info.runtime.sqlite })
          : t('about.databaseValue', {
              version: String(info.catalogueVersion),
              sqlite: info.runtime.sqlite,
            }),
    ],
    [
      t('about.fuses'),
      info === null
        ? ''
        : t('about.fusesValue', {
            on: formatCount(i18n.language, on),
            off: formatCount(i18n.language, fuses.length - on),
          }),
    ],
    [t('about.dataFolder'), info?.dataFolder ?? ''],
    [t('about.machine'), t('about.machineValue', { cores: navigator.hardwareConcurrency })],
  ];

  return (
    <div className={styles['column']}>
      <table className={styles['table']} aria-label={t('about.label')}>
        <tbody>
          {rows.map(([name, value]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Switch
        label={t('overlay.label')}
        description={t('overlay.description')}
        isSelected={isOverlayShown ?? false}
        isDisabled={isOverlayShown === null}
        onChange={overlay.set}
      />
      <p className={styles['privacy']}>
        <span className={styles['glyph']}>{LOCK}</span> {t('privacy')}
      </p>
      <p className={styles['note']} role="status">
        {exportLine}
      </p>
    </div>
  );
}
