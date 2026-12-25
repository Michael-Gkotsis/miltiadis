import { useTranslation } from 'react-i18next';
import type { IpcError, ProjectRow } from '@/shared/api/index.ts';
import { dateText, dayOf, timeText } from '../lib/when.ts';

type Items = NonNullable<ProjectRow['about']>['items'];

/** The words that several windows of the projects share. */
export function useWords() {
  const { t, i18n } = useTranslation('manage-projects');

  const when = (atMs: number): string => {
    const now = Date.now();
    const time = timeText(i18n.language, atMs);
    switch (dayOf(atMs, now)) {
      case 'today':
        return t('day.today', { time });
      case 'yesterday':
        return t('day.yesterday', { time });
      case 'earlier':
        return dateText(i18n.language, atMs, now);
    }
  };

  /** What a project holds, such as "14 drawings, 1 video". */
  const held = (items: Items, versions = 0): string => {
    const countOf = (path: string): number =>
      items.find((entry) => entry.path === path)?.items ?? 0;
    const drawings = countOf('drawings.json');
    const terrain = countOf('terrain.json');
    const views = countOf('map.json');
    const videos = countOf('studio.json');
    const parts = [
      drawings > 0 && t('items.drawings', { count: drawings }),
      terrain > 0 && t('items.terrain', { count: terrain }),
      views > 0 && t('items.views', { count: views }),
      videos > 0 && t('items.videos', { count: videos }),
      versions > 0 && t('items.versions', { count: versions }),
    ].filter((part) => part !== false);
    return parts.length === 0 ? t('items.empty') : parts.join(', ');
  };

  // The other codes are of calls that failed: the log has more to say of them.
  const refusals: Readonly<Partial<Record<IpcError['code'], string>>> = {
    'project.missing': t('refused.missing'),
    'project.invalid': t('refused.invalid'),
    'project.newer-schema': t('refused.newerSchema'),
    'project.no-space': t('refused.noSpace'),
    'project.not-saved': t('refused.notSaved'),
  };
  const refusal = (code: IpcError['code']): string => refusals[code] ?? t('refused.other');

  return { t, when, held, refusal, nameOf: (name: string): string => name || t('unnamed') };
}
