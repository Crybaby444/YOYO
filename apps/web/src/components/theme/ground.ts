import type { ResolvedTheme } from '@yoyo/shared';

/** The theme ground per theme (tokens.css `--canvas`): the browser bar takes it (`<meta name="theme-color">`). */
export const GROUND: Record<ResolvedTheme, string> = { light: '#f4f1e6', dark: '#0b0e19' };
