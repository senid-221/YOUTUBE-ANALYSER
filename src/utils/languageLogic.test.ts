import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_LANGUAGE_STORAGE_KEY,
  getStoredAppLanguage,
  normalizeAppLanguage,
  persistAppLanguage,
  toAiLanguageName,
  toggleAppLanguage,
} from './languageLogic';

test('normalizeAppLanguage defaults to Kinyarwanda (rw) and recognizes English', () => {
  assert.equal(normalizeAppLanguage(undefined), 'rw');
  assert.equal(normalizeAppLanguage(''), 'rw');
  assert.equal(normalizeAppLanguage('Kinyarwanda'), 'rw');
  assert.equal(normalizeAppLanguage('rw'), 'rw');
  assert.equal(normalizeAppLanguage('en'), 'en');
  assert.equal(normalizeAppLanguage('English'), 'en');
  assert.equal(normalizeAppLanguage('  ENG '), 'en');
});

test('toAiLanguageName returns full language label for Gemini prompts', () => {
  assert.equal(toAiLanguageName('rw'), 'Kinyarwanda');
  assert.equal(toAiLanguageName('en'), 'English');
});

test('toggleAppLanguage alternates cleanly between rw (left) and en (right)', () => {
  assert.equal(toggleAppLanguage('rw'), 'en');
  assert.equal(toggleAppLanguage('en'), 'rw');
});

test('getStoredAppLanguage and persistAppLanguage round-trip via storage', () => {
  const map = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, val: string) => {
      map.set(key, val);
    },
  };

  assert.equal(getStoredAppLanguage(mockStorage), 'rw');
  persistAppLanguage('en', mockStorage);
  assert.equal(map.get(AI_LANGUAGE_STORAGE_KEY), 'en');
  assert.equal(getStoredAppLanguage(mockStorage), 'en');
  persistAppLanguage('rw', mockStorage);
  assert.equal(getStoredAppLanguage(mockStorage), 'rw');
});
