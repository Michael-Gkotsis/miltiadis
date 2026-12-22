import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Dialog } from '@/shared/ui/index.ts';
import { kernelSelfTest } from '../lib/kernel-self-test.ts';
import { startProbe } from '../lib/run-probe.ts';
import type { ProbeMode } from '../model/probe-state.ts';
import { AboutColumn } from './about-column.tsx';
import type { DiagnosticsPanelProps } from './diagnostics-panel.tsx';
import styles from './diagnostics-dialog.module.css';
import { CROSS, EXPORT } from './glyphs.tsx';
import { ProbeColumn } from './probe-column.tsx';

export function DiagnosticsDialog(props: DiagnosticsPanelProps) {
  const { diagnostics, api, map, isBlocked, onError, onFault } = props;
  const { t } = useTranslation('diagnostics-panel');
  const { probe, kernels } = useSyncExternalStore(
    diagnostics.store.subscribe,
    diagnostics.store.getState,
  );
  const [exported, setExported] = useState<'saved' | 'failed' | null>(null);
  const isRunning = probe.kind === 'running';

  useEffect(() => {
    diagnostics.checkKernels(async () => {
      try {
        const isRight = await kernelSelfTest(onFault);
        if (!isRight) onError('kernel-selftest', new Error('kernel.selftest'));
        return isRight;
      } catch (error) {
        onError('kernel-selftest', error);
        return false;
      }
    });
  }, [diagnostics, onError, onFault]);

  const run = (mode: ProbeMode): void => {
    if (map === null) return;
    startProbe(mode, { probe: api.probe, map, diagnostics, onError, onFault });
  };
  const exportBundle = async (): Promise<void> => {
    setExported(null);
    const reply = await api.diagnostics.exportBundle();
    if (reply.ok) setExported(reply.value.saved ? 'saved' : null);
    else if (reply.error.code !== 'user.cancelled') setExported('failed');
  };
  const needs = isBlocked ? t('probe.needsGraphics') : t('probe.needsMap');

  return (
    <Dialog
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) diagnostics.close();
      }}
      size="wide"
      title={t('title')}
      headerNote={t('shortcut')}
      closeLabel={t('close')}
      footer={
        <>
          <span className={styles['start']}>
            {probe.kind === 'running' ? (
              <Button icon={CROSS} isDisabled={probe.isStopping} onPress={probe.cancel}>
                {t('actions.cancel')}
              </Button>
            ) : (
              <Button
                isDisabled={map === null}
                onPress={() => {
                  run('full');
                }}
              >
                {t('actions.full')}
              </Button>
            )}
          </span>
          <Button
            isDisabled={isRunning || map === null}
            onPress={() => {
              run('quick');
            }}
          >
            {t('actions.quick')}
          </Button>
          <Button
            icon={EXPORT}
            onPress={() => {
              void exportBundle();
            }}
          >
            {t('actions.export')}
          </Button>
        </>
      }
    >
      <div className={styles['columns']}>
        <AboutColumn
          api={api}
          kernels={kernels}
          exportLine={
            exported === null ? '' : t(exported === 'saved' ? 'export.saved' : 'export.failed')
          }
        />
        <ProbeColumn probe={probe} needs={map === null ? needs : null} />
      </div>
    </Dialog>
  );
}
