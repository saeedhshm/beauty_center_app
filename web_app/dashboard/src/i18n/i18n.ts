import { createContext, useContext } from 'react';
import type { Direction, Locale, Variables } from './translations';

interface I18nValue {
  locale: Locale;
  direction: Direction;
  setLocale: (locale: Locale) => void;
  t: (arabic: string, variables?: Variables) => string;
}

export const I18nContext = createContext<I18nValue | null>(null);

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside I18nProvider');
  return value;
}
