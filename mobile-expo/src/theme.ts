/**
 * The app is one long bureaucratic errand: a candidate assembles a dossier that
 * German employers will verify. The palette is built around that — cool office
 * paper, near-black ink with a green cast, and a deep seal green that means
 * "approved". Ochre is reserved strictly for things still in progress, so the
 * two accents never compete: green is done, ochre is pending.
 */
const palette = {
  paper: '#f6f7f5',
  card: '#ffffff',
  ink: '#141a17',
  inkMuted: '#5b6a62',
  accent: '#1c4a38',
  accentSoft: '#1c4a3810',
  accentDim: '#4d7a68',
  attention: '#a8721a',
  attentionSoft: '#f6ecd9',
  line: '#e2e5e0',
  error: '#a03427',
  success: '#1c4a38',
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 };
export const radius = { sm: 6, md: 10, lg: 14, pill: 999 };

export const fonts = {
  display: 'SpaceGrotesk_600SemiBold',
  displayMedium: 'SpaceGrotesk_500Medium',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemiBold: 'Inter_600SemiBold',
  /** The official voice: step indices, reference numbers, eyebrows, phone
   *  numbers. Anything the form itself would have printed on it. */
  mono: 'IBMPlexMono_500Medium',
};

/** Mono is always set in caps and tracked out, so it needs its own scale. */
export const type = {
  eyebrow: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.4 },
  index: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
  title: { fontFamily: fonts.display, fontSize: 26, letterSpacing: -0.5 },
  subtitle: { fontFamily: fonts.display, fontSize: 19, letterSpacing: -0.3 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: fonts.bodyMedium, fontSize: 13 },
} as const;

/** Light only — dark mode was removed deliberately; there is one surface to design for. */
export function useTheme() {
  return palette;
}

export type Theme = typeof palette;
