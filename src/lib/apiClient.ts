import { auth } from './firebase';
import { getStoredAppLanguage, toAiLanguageName } from '../utils/languageLogic';

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('X-AI-Language')) {
    headers.set('X-AI-Language', toAiLanguageName(getStoredAppLanguage()));
  }
  const currentUser = auth.currentUser;
  if (currentUser) {
    const token = await currentUser.getIdToken();
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(input, {
    ...init,
    credentials: 'include',
    headers,
  });
}
