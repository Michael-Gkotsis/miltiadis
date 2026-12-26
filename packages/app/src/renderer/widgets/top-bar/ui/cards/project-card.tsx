import { useTranslation } from 'react-i18next';
import { ProjectRows, type ProjectWindows } from '@/features/manage-projects/index.ts';
import type { Api } from '@/shared/api/index.ts';
import { useCommandOf } from '@/shared/lib/index.ts';
import { CardRow, CardSection } from '@/shared/ui/index.ts';
import { DisplayChoices } from '../display-choices.tsx';
import { GLYPHS } from '../glyphs.tsx';
import styles from './cards.module.css';

interface ProjectCardProps {
  readonly windows: ProjectWindows;
  readonly api: Pick<Api, 'settings'>;
  readonly onAbout: () => void;
}

/** The project as a whole, and how the application looks and speaks. */
export function ProjectCard({ windows, api, onAbout }: ProjectCardProps) {
  const { t } = useTranslation('top-bar');
  const { t: tx } = useTranslation('exchange');
  const commandOf = useCommandOf();
  return (
    <div className={styles['halves']}>
      <CardSection>
        <ProjectRows windows={windows} />
        <CardRow {...commandOf('bringIn')} icon={GLYPHS.bringIn} label={tx('bringIn')} />
        <CardRow {...commandOf('help')} icon={GLYPHS.keys} label={t('project.keys')} />
        <CardRow icon={GLYPHS.about} label={t('project.about')} onPress={onAbout} />
      </CardSection>
      <div className={styles['choices']} data-half>
        <DisplayChoices settings={api.settings} />
      </div>
    </div>
  );
}
