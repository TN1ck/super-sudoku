import {useCallback, useSyncExternalStore} from "react";
import {safeGetStorageItem} from "./utils/storage";
import en from "./locales/en.json";
import fr from "./locales/fr.json";
import es from "./locales/es.json";
import de from "./locales/de.json";
import it from "./locales/it.json";
import pt from "./locales/pt.json";
import zh from "./locales/zh.json";

export enum Language {
  EN = "en",
  FR = "fr",
  ES = "es",
  DE = "de",
  IT = "it",
  PT = "pt",
  ZH = "zh",
}

export type TranslationKey = keyof typeof en;
export type TranslationParams = Record<string, string | number>;

export const LANGUAGE_TRANSLATIONS: Record<Language, string> = {
  [Language.EN]: "English",
  [Language.FR]: "Français",
  [Language.ES]: "Español",
  [Language.DE]: "Deutsch",
  [Language.IT]: "Italiano",
  [Language.PT]: "Português",
  [Language.ZH]: "中文",
};

export const LANGUAGES = [Language.EN, Language.FR, Language.ES, Language.DE, Language.IT, Language.PT, Language.ZH];

const RESOURCES: Record<Language, Record<TranslationKey, string>> = {
  [Language.EN]: en,
  [Language.FR]: fr,
  [Language.ES]: es,
  [Language.DE]: de,
  [Language.IT]: it,
  [Language.PT]: pt,
  [Language.ZH]: zh,
};

// Detect saved or browser language and return a supported language
const getBrowserLanguage = (): Language => {
  if (typeof window === "undefined") {
    return Language.EN;
  }

  const savedLang = safeGetStorageItem("language");
  if (savedLang && LANGUAGES.includes(savedLang as Language)) {
    return savedLang as Language;
  }

  const browserLang = typeof navigator !== "undefined" ? navigator.language?.split("-")[0]?.toLowerCase() : undefined;
  return LANGUAGES.find((lang) => lang === browserLang) ?? Language.EN;
};

let currentLanguage: Language = getBrowserLanguage();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getLanguage(): Language {
  return currentLanguage;
}

export function changeLanguage(lang: string): void {
  const normalized = lang.split("-")[0]?.toLowerCase();
  const next = LANGUAGES.find((supported) => supported === normalized);
  if (!next || next === currentLanguage) {
    return;
  }
  currentLanguage = next;
  for (const listener of listeners) {
    listener();
  }
}

function formatTranslation(language: Language, key: TranslationKey, params?: TranslationParams): string {
  const template = RESOURCES[language][key] ?? RESOURCES[Language.EN][key] ?? key;
  if (!params) {
    return template;
  }
  return template.replace(/\{\{(\w+)\}\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  );
}

export function t(key: TranslationKey, params?: TranslationParams): string {
  return formatTranslation(currentLanguage, key, params);
}

export function useTranslation() {
  const language = useSyncExternalStore(subscribe, getLanguage, getLanguage);
  const translate = useCallback(
    (key: TranslationKey, params?: TranslationParams) => formatTranslation(language, key, params),
    [language],
  );

  return {t: translate, language, changeLanguage};
}
