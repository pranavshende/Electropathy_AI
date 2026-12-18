export interface ThemeTokens {
  mode: 'light' | 'dark';
  primary: string;
  primaryDark: string;
  primaryLight: string;
  accent: string;
  accentLight: string;
  brass: string;
  sidebarBg: string;
  bgPage: string;
  bgSurface: string;
  bgElevated: string;
  bgSubtle: string;
  textMain: string;
  textMuted: string;
  textLight: string;
  borderLight: string;
  borderMedium: string;
  success: string;
  successLight: string;
  warning: string;
  warningLight: string;
  danger: string;
  dangerLight: string;
}

export const LIGHT_TOKENS: ThemeTokens = {
  mode: 'light',
  primary: '#0F4C5C',
  primaryDark: '#0B3945',
  primaryLight: '#EAF2F4',
  accent: '#2A6F68',
  accentLight: '#E9F3F1',
  brass: '#9A7B3E',
  sidebarBg: '#111C26',
  bgPage: '#F7F6F2',
  bgSurface: '#FFFFFF',
  bgElevated: '#FBFAF8',
  bgSubtle: '#F0EFE9',
  textMain: '#16202A',
  textMuted: '#5C6773',
  textLight: '#8A94A0',
  borderLight: '#E4E2DC',
  borderMedium: '#D3CFC5',
  success: '#1E5B3A',
  successLight: '#EAF4EE',
  warning: '#7A5612',
  warningLight: '#FBF5E6',
  danger: '#8B2323',
  dangerLight: '#FCECEC',
};

export const DARK_TOKENS: ThemeTokens = {
  mode: 'dark',
  primary: '#3D8B9E',
  primaryDark: '#2C6F80',
  primaryLight: 'rgba(61, 139, 158, 0.16)',
  accent: '#4E9E94',
  accentLight: 'rgba(78, 158, 148, 0.14)',
  brass: '#9A7B3E',
  sidebarBg: '#111C26',
  bgPage: '#0E141B',
  bgSurface: '#151D26',
  bgElevated: '#1A2430',
  bgSubtle: '#1D2835',
  textMain: '#EDF1F5',
  textMuted: '#93A1B1',
  textLight: '#6B7989',
  borderLight: '#25303D',
  borderMedium: '#314050',
  success: '#6EE7B7',
  successLight: 'rgba(16, 185, 129, 0.14)',
  warning: '#FCD34D',
  warningLight: 'rgba(245, 158, 11, 0.14)',
  danger: '#FCA5A5',
  dangerLight: 'rgba(239, 68, 68, 0.14)',
};
