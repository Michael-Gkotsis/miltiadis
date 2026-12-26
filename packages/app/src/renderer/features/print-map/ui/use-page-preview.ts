import type { PrintSettings, ReferenceSystemId } from '@miltiadis/domain';
import type { i18n as I18n } from 'i18next';
import { useEffect, useState } from 'react';
import type { SvgNode } from '@/shared/lib/index.ts';
import { isSeveral, planOf } from '../lib/print-plan.ts';
import { makePage } from '../model/print-pages.ts';
import type { PrintSession } from '../model/print-session.ts';

/** How long the sheet rests before it is drawn. */
const REST_MS = 250;

export interface PagePreview {
  readonly svg: SvgNode;
  /** The settings that it shows; it is out of date for any others. */
  readonly settings: PrintSettings;
}

/**
 * The only page of one sheet as it will be printed, with as many dots as the screen shows: drawn by the same
 * code that prints, once the settings rest and anew when the language changes. Null until the first is
 * drawn, and for several sheets.
 */
export function usePagePreview(
  session: PrintSession,
  settings: PrintSettings,
  system: ReferenceSystemId,
  dpi: number,
  i18n: I18n,
): PagePreview | null {
  const [preview, setPreview] = useState<PagePreview | null>(null);
  const [analysis, setAnalysis] = useState(0);
  useEffect(
    () =>
      session.onAnalysis(() => {
        setAnalysis((count) => count + 1);
      }),
    [session],
  );
  useEffect(() => {
    const plan = isSeveral(settings) ? null : planOf(settings, system);
    if (plan === null || dpi <= 0) return undefined;
    const stopping = new AbortController();
    let urls: readonly string[] = [];
    const draw = async (): Promise<void> => {
      // The packs beside the open one come after the view: without this wait the sheet would lack some of them.
      const letGo = await session.cover(plan);
      try {
        stopping.signal.throwIfAborted();
        const source = session.source(i18n);
        if (source === null) return;
        const { svg } = await makePage(source, settings, plan, 1, {
          dpi: [dpi],
          hrefs: (pictures) => {
            urls = pictures.map((picture) => URL.createObjectURL(picture));
            return urls;
          },
          signal: stopping.signal,
        });
        if (!stopping.signal.aborted) setPreview({ svg, settings });
      } finally {
        letGo();
      }
    };
    const timer = window.setTimeout(() => {
      // Without a preview the map itself stays under the sheet; the job says why nothing can be drawn.
      draw().catch(() => undefined);
    }, REST_MS);
    return () => {
      window.clearTimeout(timer);
      stopping.abort();
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, [session, settings, system, dpi, i18n, i18n.language, analysis]);
  return preview;
}
