import { Platform, useColorScheme } from 'react-native';

const brand = {
  primary: '#6D5BFF',
  primaryDark: '#5241E6',
  accent: '#22D3EE',
  success: '#16A34A',
  warning: '#D97706',
  danger: '#DC2626',
};

export const Colors = {
  light: {
    ...brand,
    text: '#0F1222',
    textSecondary: '#5B6075',
    background: '#F7F7FB',
    card: '#FFFFFF',
    border: '#E4E5EE',
    bubbleUser: brand.primary,
    bubbleUserText: '#FFFFFF',
    bubbleBot: '#FFFFFF',
    input: '#FFFFFF',
  },
  dark: {
    ...brand,
    text: '#F4F5FA',
    textSecondary: '#A3A8BD',
    background: '#0B0C14',
    card: '#151726',
    border: '#262A40',
    bubbleUser: brand.primary,
    bubbleUserText: '#FFFFFF',
    bubbleBot: '#1B1E31',
    input: '#151726',
  },
};

export type Theme = typeof Colors.light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? Colors.dark : Colors.light;
}

export const Radius = { sm: 8, md: 14, lg: 22, pill: 999 } as const;
export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const Mono = Platform.select({ ios: 'Menlo', default: 'monospace' });
