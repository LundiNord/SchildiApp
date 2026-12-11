import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { de, type Strings } from './de';
import { en } from './en';

export type Lang = 'de' | 'en';
/** What the person picked; "system" follows the device language. */
export type LangPref = Lang | 'system';

export const DICTIONARIES: Record<Lang, Strings> = { de, en };
export const LOCALE_TAGS: Record<Lang, string> = { de: 'de-DE', en: 'en-GB' };
const STORAGE_KEY = 'schildi-app/language';

/** German for German-speaking devices, English for everyone else. */
export function deviceLang(): Lang {
  try {
    const code = getLocales()[0]?.languageCode?.toLowerCase();
    return code === 'de' ? 'de' : 'en';
  } catch {
    return 'de';
  }
}

export const resolveLang = (pref: LangPref, device: Lang = deviceLang()): Lang => (pref === 'system' ? device : pref);

// The language in use, for code outside of components (error texts, date formatting).
let current: Lang = deviceLang();
export const getLang = () => current;
export const strings = (): Strings => DICTIONARIES[current];
export const localeTag = (lang: Lang = current) => LOCALE_TAGS[lang];
/** Only for tests and the provider. */
export function setLang(lang: Lang) {
  current = lang;
}

type I18n = { lang: Lang; pref: LangPref; t: Strings; setPref: (pref: LangPref) => void };
const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<LangPref>('system');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((v) => {
        if (v === 'de' || v === 'en' || v === 'system') {
          setLang(resolveLang(v));
          setPrefState(v);
        }
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const setPref = useCallback((next: LangPref) => {
    // The module-level language changes before the re-render, so helpers match the components
    setLang(resolveLang(next));
    setPrefState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  }, []);

  const lang = resolveLang(pref);

  const value = useMemo(() => ({ lang, pref, t: DICTIONARIES[lang], setPref }), [lang, pref, setPref]);
  // Wait for the stored choice so the app doesn't flash in the other language
  if (!loaded) return null;
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Strings of the current language. Outside the provider (tests), the module-level language is used. */
export function useT(): Strings {
  return useContext(I18nContext)?.t ?? DICTIONARIES[current];
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  return ctx ?? { lang: current, pref: 'system', t: DICTIONARIES[current], setPref: () => {} };
}
