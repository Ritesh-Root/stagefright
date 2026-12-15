// StageFright's theme: the prompt corner of a dark theatre.
// House-black surfaces, worklight amber for focus and the current cue,
// curtain crimson for live/hot, gel teal for steady, warm paper text.
import { defineTheme } from '@astryxdesign/core/theme';
import { chocolateTheme } from '@astryxdesign/theme-chocolate';

export const colorModes = ['dark'];

const house = '#0e0c0b';
const paper = '#f3e9d8';
const worklight = '#f2a93b';
const crimson = '#e0475a';
const teal = '#3fbfae';

export const stageTheme = defineTheme({
  name: 'stage',
  extends: chocolateTheme,
  typography: {
    scale: { base: 16, ratio: 1.25 },
    body: { family: 'Atkinson Hyperlegible Next', fallbacks: 'system-ui, sans-serif' },
    heading: { family: 'Fraunces Variable', fallbacks: 'Georgia, serif' },
    code: { family: 'IBM Plex Mono', fallbacks: 'ui-monospace, Menlo, monospace' },
  },
  radius: { base: 3, multiplier: 1 },
  tokens: {
    '--color-background-body': house,
    '--color-background-surface': '#151210',
    '--color-background-card': '#1b1714',
    '--color-background-muted': '#231e1a',
    '--color-background-popover': '#211c18',
    '--color-background-inverted': paper,
    '--color-border': '#342d27',
    '--color-border-control': '#4d4238',
    '--color-border-emphasized': '#6a5a49',

    '--color-text-primary': paper,
    '--color-text-secondary': '#c2b29b',
    '--color-text-disabled': '#857563',
    '--color-icon-primary': paper,
    '--color-icon-secondary': '#c2b29b',
    '--color-icon-disabled': '#857563',

    '--color-accent': worklight,
    '--color-accent-muted': '#3a2a12',
    '--color-on-accent': '#1a1206',
    '--color-text-accent': '#f7c070',
    '--color-icon-accent': '#f7c070',

    '--color-error': crimson,
    '--color-error-muted': '#3d1519',
    '--color-on-error': '#fff6f2',
    '--color-on-error-muted': '#ffc9cf',
    '--color-text-error': '#ff8e9a',
    '--color-icon-error': '#ff8e9a',
    '--color-border-error': crimson,

    '--color-success': teal,
    '--color-success-muted': '#10302c',
    '--color-on-success': '#04201c',
    '--color-on-success-muted': '#a6efe3',
    '--color-text-success': '#74dccb',
    '--color-icon-success': '#74dccb',
    '--color-border-success': teal,

    '--color-warning': '#e8a23a',
    '--color-warning-muted': '#382811',
    '--color-on-warning': '#1a1206',
    '--color-on-warning-muted': '#f6d29a',
    '--color-text-warning': '#f4c070',
    '--color-icon-warning': '#f4c070',
    '--color-border-warning': '#e8a23a',

    '--color-info': '#8fb3d9',
    '--color-info-muted': '#17222f',
    '--color-on-info': '#08121d',
    '--color-on-info-muted': '#c9dcf0',
    '--color-text-info': '#a9c6e6',
    '--color-icon-info': '#a9c6e6',
    '--color-border-info': '#8fb3d9',
  },
});
