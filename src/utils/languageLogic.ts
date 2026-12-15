export type AppLanguage = 'rw' | 'en';

export const AI_LANGUAGE_STORAGE_KEY = 'cp_ai_language';

export function normalizeAppLanguage(value?: string | null): AppLanguage {
  const normalized = (value || '').trim().toLowerCase();
  if (normalized === 'en' || normalized === 'english' || normalized === 'eng') {
    return 'en';
  }
  return 'rw';
}

export function toAiLanguageName(lang: AppLanguage): 'Kinyarwanda' | 'English' {
  return lang === 'en' ? 'English' : 'Kinyarwanda';
}

export function toggleAppLanguage(lang: AppLanguage): AppLanguage {
  return lang === 'rw' ? 'en' : 'rw';
}

export function getStoredAppLanguage(
  storage: Pick<Storage, 'getItem'> | null | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : null,
): AppLanguage {
  if (!storage) return 'rw';
  try {
    return normalizeAppLanguage(storage.getItem(AI_LANGUAGE_STORAGE_KEY));
  } catch {
    return 'rw';
  }
}

export function persistAppLanguage(
  lang: AppLanguage,
  storage: Pick<Storage, 'setItem'> | null | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : null,
): void {
  if (!storage) return;
  try {
    storage.setItem(AI_LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Ignore storage quota/access errors
  }
}
