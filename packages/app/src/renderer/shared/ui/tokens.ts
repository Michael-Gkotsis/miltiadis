// GENERATED: by `pnpm tools tokens` (packages/tools/src/tokens/generate.ts) from docs/design/tokens/tokens.json. Edit the JSON, not this file.

// Numbers are px for lengths and ms for durations; a name is the custom property without `--`.

/** Colours of each theme as CSS hex (`#rrggbb`, or `#rrggbbaa`). An empty theme is a slot not yet filled. */
export const COLORS = {
  dark: {
    bg: '#0d1117',
    chrome: '#10151c',
    timebar: '#121820',
    surface: '#151b23',
    'surface-overlay': '#151b23ee',
    'chrome-overlay': '#10151cf2',
    'surface-raised': '#1b222c',
    control: '#222b37',
    selected: '#2c3a4d',
    'row-selected': '#1f2a38',
    track: '#2f3a48',
    'switch-off': '#68788d',
    line: '#2b3543',
    'line-subtle': '#232c38',
    'line-control': '#68788d',
    'line-chip': '#3a4658',
    'line-selected': '#4a6283',
    ink: '#e6eaf0',
    'ink-strong': '#ffffff',
    'ink-2': '#c9d2de',
    muted: '#a3afbf',
    faint: '#7d8a9c',
    accent: '#f2b441',
    'on-accent': '#14110a',
    'accent-soft': '#2a2312',
    'accent-line': '#5a4a20',
    'accent-ink': '#f6d79a',
    info: '#5aa7ff',
    'info-soft': '#1f3556',
    'info-ink': '#9cc2ff',
    link: '#8cc4ff',
    'link-hover': '#b9dcff',
    success: '#4cc38a',
    'success-line': '#245a40',
    'success-soft': '#1b2a1f',
    'success-line-2': '#2f5a3a',
    danger: '#ff7474',
    'hostile-ink': '#ff8f8f',
    'hostile-ink-2': '#ffb3b3',
    'hostile-soft': '#3a1f22',
    'hostile-soft-2': '#2a1d1f',
    'hostile-line': '#5a2f2f',
    'hostile-soft-3': '#2a1d1d',
    'hostile-line-2': '#7a3a3a',
    'hostile-icon': '#ff5c5c',
    pending: '#4a5566',
    'surface-sunken': '#0f141b',
    workspace: '#2a2f36',
    fire: '#ff9f1a',
    'key-event': '#c084fc',
    'chart-1': '#338ced',
    'chart-2': '#e76624',
    'chart-1-light': '#86b6f0',
    'chart-neutral': '#8a96a8',
    'chart-relief': '#6b5a3e',
    'chart-relief-line': '#c9a878',
    'task-assault': '#ff9f5a',
    'phase-1': '#2a4a7a',
    'phase-2': '#2c5d6e',
    'phase-3': '#6a3d2a',
    'phase-4': '#3f4a2a',
    'map-ground': '#d8d4c2',
    'map-grid': '#20324a',
    'map-friendly': '#1a3f9a',
    'map-hostile': '#c0182a',
    'map-hostile-ink': '#7a1020',
    'map-alert': '#b3261e',
    'map-key-terrain': '#7a2fb0',
    'map-key-terrain-ink': '#5d1f8a',
    'map-avenue': '#2f6b2f',
    'map-dead-ground': '#2b3543',
    'map-viewshed': '#12a150',
    'map-seen-few': '#aadeaa',
    'map-seen-some': '#6ec482',
    'map-seen-many': '#28965a',
    'map-seen-most': '#065f32',
    'map-blocked': '#e6463c',
    'map-hazard': '#e07a00',
    'map-hazard-ink': '#b35f00',
    'map-planning-ink': '#7a5200',
    'map-actual-ink': '#9a5200',
    'map-note': '#fff8d6',
    'map-chip': '#e9e6d8',
    'map-halo': '#ffffff',
    'map-wood': '#b3cc99',
    'map-scrub': '#cbd8ae',
    'map-field': '#ede8c7',
    'map-built': '#d6cdbd',
    'map-rock': '#c6c2ba',
    'map-sand': '#efe3b8',
    'map-wetland': '#bcd3c2',
    'map-water': '#94bfdb',
    'map-water-ink': '#3a6a90',
    'map-road': '#fbf6e8',
    'map-road-casing': '#a58a5a',
    'map-track': '#8b7552',
    'map-building': '#7d746a',
    'map-contour': '#9c7a4e',
    'map-contour-index': '#8a6238',
    'map-contour-ink': '#7a5530',
    'map-label': '#3b3a36',
    'map-label-relief': '#4a3a22',
    'frame-friend': '#80e0ff',
    'frame-hostile': '#ff8080',
    'frame-neutral': '#aaffaa',
    'frame-unknown': '#ffff80',
    paper: '#fbfaf6',
    'paper-ink': '#111111',
  },
  day: {},
  'night-map': {},
} as const;

/** Shadows of each theme, as CSS `box-shadow` values. */
export const SHADOWS = {
  dark: {
    'shadow-menu': '0 10px 30px #00000088',
    'shadow-dialog': '0 20px 60px #00000099',
    'shadow-paper': '0 8px 30px #00000088',
    'shadow-overlay': '0 8px 24px #00000088',
  },
  day: {},
  'night-map': {},
} as const;

export type ThemeId = keyof typeof COLORS;

export type ColorToken = keyof (typeof COLORS)['dark'];

/** The `space` group of the source, the same in every theme. */
export const SPACE = {
  'space-2': 2,
  'space-3': 3,
  'space-4': 4,
  'space-5': 5,
  'space-6': 6,
  'space-8': 8,
  'space-10': 10,
  'space-12': 12,
  'space-14': 14,
  'space-16': 16,
  'space-18': 18,
  'space-20': 20,
} as const;

/** The `radius` group of the source, the same in every theme. */
export const RADIUS = {
  'radius-xs': 2,
  'radius-sm': 3,
  'radius-menu-item': 5,
  'radius-md': 6,
  'radius-lg': 8,
  'radius-xl': 10,
  'radius-2xl': 12,
  'radius-pill': 999,
} as const;

/** The `size` group of the source, the same in every theme. */
export const SIZE = {
  'size-target-min': 44,
  'size-control': 44,
  'size-topbar': 48,
  'size-runbar': 46,
  'size-timebar': 58,
  'size-statusbar': 28,
  'size-panel': 300,
  'size-menu': 220,
  'size-focus-ring': 2,
} as const;

/** The `component-size` group of the source, the same in every theme. */
export const COMPONENT_SIZE = {
  'size-border': 1,
  'size-focus-offset': 2,
  'size-switch-width': 28,
  'size-switch-height': 16,
  'size-switch-thumb': 12,
  'size-progress-track': 6,
  'size-message': 520,
  'size-dialog': 560,
  'size-layers-panel': 272,
  'size-dialog-wide': 720,
  'size-dialog-large': 960,
} as const;

/** The `font` group of the source, the same in every theme. */
export const FONT = {
  'font-sans': "Inter, system-ui, 'Segoe UI', sans-serif",
  'font-mono': "'JetBrains Mono', Inter, ui-monospace, Consolas, monospace",
} as const;

/** The `type` group of the source, the same in every theme. */
export const TYPE = {
  heading: {
    family: "Inter, system-ui, 'Segoe UI', sans-serif",
    sizePx: 20,
    weight: 700,
    lineHeightPx: 26,
    letterSpacingPx: 0,
  },
  title: {
    family: "Inter, system-ui, 'Segoe UI', sans-serif",
    sizePx: 13,
    weight: 600,
    lineHeightPx: 18,
    letterSpacingPx: 0,
  },
  body: {
    family: "Inter, system-ui, 'Segoe UI', sans-serif",
    sizePx: 13,
    weight: 400,
    lineHeightPx: 18,
    letterSpacingPx: 0,
  },
  tab: {
    family: "Inter, system-ui, 'Segoe UI', sans-serif",
    sizePx: 12.5,
    weight: 500,
    lineHeightPx: 16,
    letterSpacingPx: 0,
  },
  control: {
    family: "Inter, system-ui, 'Segoe UI', sans-serif",
    sizePx: 12,
    weight: 400,
    lineHeightPx: 16,
    letterSpacingPx: 0,
  },
  small: {
    family: "Inter, system-ui, 'Segoe UI', sans-serif",
    sizePx: 11.5,
    weight: 400,
    lineHeightPx: 16,
    letterSpacingPx: 0,
  },
  caption: {
    family: "Inter, system-ui, 'Segoe UI', sans-serif",
    sizePx: 11,
    weight: 400,
    lineHeightPx: 14,
    letterSpacingPx: 0,
  },
  label: {
    family: "Inter, system-ui, 'Segoe UI', sans-serif",
    sizePx: 10.5,
    weight: 600,
    lineHeightPx: 14,
    letterSpacingPx: 0.84,
  },
  micro: {
    family: "Inter, system-ui, 'Segoe UI', sans-serif",
    sizePx: 10,
    weight: 400,
    lineHeightPx: 12,
    letterSpacingPx: 0,
  },
  banner: {
    family: "Inter, system-ui, 'Segoe UI', sans-serif",
    sizePx: 10,
    weight: 800,
    lineHeightPx: 14,
    letterSpacingPx: 1.2,
  },
  'mono-value': {
    family: "'JetBrains Mono', Inter, ui-monospace, Consolas, monospace",
    sizePx: 20,
    weight: 700,
    lineHeightPx: 26,
    letterSpacingPx: 0,
  },
  'mono-time': {
    family: "'JetBrains Mono', Inter, ui-monospace, Consolas, monospace",
    sizePx: 13,
    weight: 500,
    lineHeightPx: 16,
    letterSpacingPx: 0,
  },
  mono: {
    family: "'JetBrains Mono', Inter, ui-monospace, Consolas, monospace",
    sizePx: 12,
    weight: 400,
    lineHeightPx: 16,
    letterSpacingPx: 0,
  },
  'mono-small': {
    family: "'JetBrains Mono', Inter, ui-monospace, Consolas, monospace",
    sizePx: 11,
    weight: 400,
    lineHeightPx: 14,
    letterSpacingPx: 0,
  },
  'mono-tick': {
    family: "'JetBrains Mono', Inter, ui-monospace, Consolas, monospace",
    sizePx: 10.5,
    weight: 400,
    lineHeightPx: 14,
    letterSpacingPx: 0,
  },
} as const;

/** The `motion` group of the source, the same in every theme. */
export const MOTION = {
  'motion-short': 120,
} as const;

/** The `opacity` group of the source, the same in every theme. */
export const OPACITY = {
  'opacity-disabled': 0.45,
  'opacity-scrim': 0.55,
} as const;
