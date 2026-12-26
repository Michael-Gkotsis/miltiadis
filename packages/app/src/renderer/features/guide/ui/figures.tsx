/**
 * The pictures of the guide, drawn with the tokens so that they follow the theme.
 *
 * @remarks
 * Owns: the drawings, 400 units wide, which is about what the column beside the map gives them.
 * Does not own: their words (`guide.json`) or where they stand (the chapters).
 * Runs in: Electron renderer.
 */
import type { FC, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './figures.module.css';

interface FrameProps {
  readonly label: string;
  readonly height: number;
  readonly children: ReactNode;
}

function Frame({ label, height, children }: FrameProps) {
  return (
    <svg
      className={styles['figure']}
      viewBox={`0 0 400 ${String(height)}`}
      role="img"
      aria-label={label}
    >
      {children}
    </svg>
  );
}

interface BoxProps {
  /** Left, top, width and height. */
  readonly at: readonly [number, number, number, number];
  readonly look?: 'plain' | 'file' | 'result';
  readonly children?: ReactNode;
}

/** A box with its words in the middle. */
function Box({ at: [x, y, width, height], look = 'plain', children }: BoxProps) {
  return (
    <>
      <rect className={styles[look]} x={x} y={y} width={width} height={height} rx={6} />
      <text
        className={look === 'result' ? styles['onResult'] : styles['words']}
        x={x + width / 2}
        y={y + height / 2 + 4}
      >
        {children}
      </text>
    </>
  );
}

function ScreenFigure() {
  const { t } = useTranslation('guide');
  return (
    <Frame label={t('figures.screen.label')} height={250}>
      <Box at={[0, 0, 400, 28]}>{t('figures.screen.bar')}</Box>
      <rect className={styles['plain']} x={0} y={32} width={20} height={186} rx={6} />
      <Box at={[24, 32, 72, 186]}>{t('figures.screen.panels')}</Box>
      <rect className={styles['map']} x={100} y={32} width={300} height={186} rx={6} />
      <Box at={[108, 40, 88, 116]}>{t('figures.screen.tools')}</Box>
      <Box at={[292, 40, 100, 116]}>{t('figures.screen.controls')}</Box>
      <Box at={[108, 166, 284, 44]}>{t('figures.screen.results')}</Box>
      <Box at={[0, 222, 400, 28]}>{t('figures.screen.status')}</Box>
    </Frame>
  );
}

const DRONES = [50, 80, 110];

function DroneFigure() {
  const { t } = useTranslation('guide');
  return (
    <Frame label={t('figures.drone.label')} height={236}>
      {DRONES.map((x) => (
        <g key={x}>
          <path className={styles['view']} d={`M${String(x)} 16l-36 68h72z`} />
          <path className={styles['drone']} d={`M${String(x - 9)} 11h18M${String(x)} 11v5`} />
        </g>
      ))}
      <path className={styles['ground']} d="M8 84h144" />
      <text className={styles['words']} x={80} y={104}>
        {t('figures.drone.photos')}
      </text>
      <path className={styles['arrow']} d="M172 50h32m-6-6l6 6-6 6" />
      <rect className={styles['plain']} x={222} y={20} width={170} height={60} rx={6} />
      <text className={styles['words']} x={307} y={46}>
        {t('figures.drone.program')}
      </text>
      <text className={styles['faint']} x={307} y={64}>
        {t('figures.drone.programText')}
      </text>
      <path className={styles['arrow']} d="M307 92v28m-6-6l6 6 6-6" />
      <Box at={[222, 132, 170, 34]} look="file">
        {t('figures.drone.heights')}
      </Box>
      <Box at={[222, 172, 170, 34]} look="file">
        {t('figures.drone.picture')}
      </Box>
      <text className={styles['words']} x={307} y={226}>
        {t('figures.drone.files')}
      </text>
      <path className={styles['arrow']} d="M206 169h-26m6-6l-6 6 6 6" />
      <Box at={[8, 144, 160, 50]} look="result">
        {t('figures.drone.pack')}
      </Box>
    </Frame>
  );
}

/** A slope with a house and three trees on it. */
const GROUND = 'M0 70C60 66 90 58 140 56H200C260 54 310 30 400 26';
const SURFACE =
  'M0 70C60 66 90 58 138 56V30L165 16L192 30V56H200C225 55 240 53 252 50C250 26 262 16 272 18C276 6 292 6 298 16C312 12 322 20 320 36C350 29 370 27 400 26';

function KindsFigure() {
  const { t } = useTranslation('guide');
  const things = (
    <path
      className={styles['things']}
      d="M140 56V30l25-14 25 14v26zM252 50c-4-22 8-34 20-32 4-12 20-12 26-2 14-4 24 4 22 20z"
    />
  );
  return (
    <Frame label={t('figures.kinds.label')} height={218}>
      {things}
      <path className={styles['surfaceLine']} d={SURFACE} />
      <text className={styles['words']} x={200} y={92}>
        {t('figures.kinds.surface')}
      </text>
      <g transform="translate(0 112)">
        {things}
        <path className={styles['ground']} d={GROUND} />
        <text className={styles['words']} x={200} y={92}>
          {t('figures.kinds.ground')}
        </text>
      </g>
    </Frame>
  );
}

/** Every figure that a chapter can show, by the id it is asked for with. */
export const FIGURES: Readonly<Record<string, FC>> = {
  screen: ScreenFigure,
  'drone-survey': DroneFigure,
  'heights-kinds': KindsFigure,
};

export function Figure({ id }: { readonly id: string }) {
  const Drawn = FIGURES[id];
  return Drawn === undefined ? null : <Drawn />;
}
