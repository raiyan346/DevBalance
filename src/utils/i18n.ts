import en from '../i18n/en.json';
import ta from '../i18n/ta.json';
import type { LanguageCode } from '../types';

type TranslationDictionary = typeof en;

const dictionaries: Record<LanguageCode, TranslationDictionary> = {
  en,
  ta
};

function resolvePath(obj: Record<string, unknown>, pathKey: string): string | null {
  const parts = pathKey.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return null;
    }
  }
  return typeof current === 'string' ? current : null;
}

export function t(
  lang: LanguageCode,
  key: string,
  params?: Record<string, string | number>
): string {
  const dict = dictionaries[lang] ?? dictionaries.en;
  let template = resolvePath(dict as unknown as Record<string, unknown>, key);
  if (!template) {
    template = resolvePath(dictionaries.en as unknown as Record<string, unknown>, key) ?? key;
  }
  if (!params) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (_, paramName: string) =>
    paramName in params ? String(params[paramName]) : `{${paramName}}`
  );
}

export function getDictionary(lang: LanguageCode): TranslationDictionary {
  return dictionaries[lang] ?? dictionaries.en;
}
