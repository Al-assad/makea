import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { soundEngine } from '../utils/sound';
import { LOCALE_META, SUPPORTED_LOCALES, type Locale } from './types';
import { translateUI, type UIKey, type UIValues } from './ui';

const STORAGE_KEY = 'makea_locale_v1';
const LEGACY_STORAGE_KEY = 'flatpack_locale_v1';

function matchLocale(tag: string | null | undefined): Locale | undefined {
  const value = tag?.trim().toLowerCase().split('-')[0];
  if (value === 'zh') return 'zh-CN';
  return SUPPORTED_LOCALES.find((locale) => locale === value);
}

export function detectInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  const fromUrl = matchLocale(new URLSearchParams(window.location.search).get('lang'));
  if (fromUrl) return fromUrl;
  try {
    const saved = matchLocale(
      window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_STORAGE_KEY),
    );
    if (saved) return saved;
  } catch {
    // Browser language remains available when local storage is restricted.
  }
  for (const language of window.navigator.languages ?? []) {
    const match = matchLocale(language);
    if (match) return match;
  }
  return matchLocale(window.navigator.language) ?? 'en';
}

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: UIKey, values?: UIValues) => string;
}
const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setCurrent] = useState(detectInitialLocale);
  const t = useCallback((key: UIKey, values?: UIValues) => translateUI(locale, key, values), [locale]);
  const setLocale = useCallback((next: Locale) => {
    setCurrent(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Selection still applies to the current session.
    }
    // Keep a shared URL consistent with a subsequent manual selection.
    const url = new URL(window.location.href);
    if (url.searchParams.has('lang')) {
      url.searchParams.set('lang', next);
      window.history.replaceState(window.history.state, '', url);
    }
    soundEngine.playUiPress();
  }, []);

  useEffect(() => {
    document.documentElement.lang = LOCALE_META[locale].htmlLang;
    document.title = t('app.documentTitle');
    const description = t('app.metaDescription');
    const metaDesc = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (metaDesc) metaDesc.content = description;
  }, [locale, t]);

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const value = useContext(LocaleContext);
  if (!value) throw new Error('useLocale must be used inside LocaleProvider');
  return value;
}
