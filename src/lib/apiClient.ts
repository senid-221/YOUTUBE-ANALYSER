import { getStoredAppLanguage, toAiLanguageName } from '../utils/languageLogic';

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('X-AI-Language')) {
    headers.set('X-AI-Language', toAiLanguageName(getStoredAppLanguage()));
  }
  const response = await fetch(input, { ...init, credentials: 'include', headers });
  if (response.status === 402 && !window.location.pathname.startsWith('/billing')) {
    window.location.assign('/billing?reason=subscription_required');
  }
  return response;
}
