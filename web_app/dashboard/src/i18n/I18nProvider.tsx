import { useLayoutEffect, useState, type ReactNode } from 'react';
import { I18nContext } from './i18n';
import { LOCALE_STORAGE_KEY, readStoredLocale, translate, type Locale, type Direction } from './translations';

export function I18nProvider({ children, initialLocale }: { children: ReactNode; initialLocale?: Locale }) {
  const [locale, setLocaleState] = useState<Locale>(() => initialLocale ?? readStoredLocale());
  const direction: Direction = locale === 'ar' ? 'rtl' : 'ltr';

  const setLocale = (next: Locale) => {
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // A blocked storage API must not prevent changing the current interface language.
    }
    document.documentElement.lang = next;
    document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
    setLocaleState(next);
  };

  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = direction;
    document.title = translate(locale, 'لوحة إدارة لمسة');
  }, [direction, locale]);

  return (
    <I18nContext.Provider value={{ locale, direction, setLocale, t: (message, variables) => translate(locale, message, variables) }}>
      {children}
    </I18nContext.Provider>
  );
}
