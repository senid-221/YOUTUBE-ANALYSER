export type AiProvider = 'openai' | 'gemini';
export type AiProgress = (event: { stage: string; message: string; provider?: AiProvider }) => void;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function requestWithRetry(url: string, init: RequestInit, provider: AiProvider, onProgress?: AiProgress): Promise<string> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, init);
      const body = await response.json().catch(() => ({})) as any;
      if (!response.ok) {
        const message = body?.error?.message || body?.message || `HTTP ${response.status}`;
        const retryable = response.status === 429 || response.status === 500 || response.status === 502 || response.status === 503 || response.status === 504;
        if (retryable && attempt < 2) {
          const delay = Math.min(1000 * (2 ** attempt), 5000);
          onProgress?.({ stage: 'retry', provider, message: `${provider} busy; retrying in ${delay / 1000}s (attempt ${attempt + 2}/3).` });
          await sleep(delay);
          continue;
        }
        throw Object.assign(new Error(`${provider} API error (${response.status}): ${message}`), { retryable });
      }
      const text = provider === 'openai'
        ? body?.choices?.[0]?.message?.content
        : body?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('');
      if (typeof text !== 'string' || !text.trim()) throw new Error(`${provider} returned an empty response.`);
      return text.trim().replace(/^\x60\x60\x60(?:json)?\s*/i, '').replace(/\s*\x60\x60\x60$/, '');
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt < 2 && /fetch failed|timeout|network/i.test(lastError.message)) await sleep(500 * (attempt + 1));
      else if (attempt === 2) throw lastError;
    }
  }
  throw lastError || new Error(`${provider} request failed.`);
}

export async function generateJsonWithFallback<T>(
  systemInstruction: string,
  input: string,
  schema: Record<string, unknown>,
  onProgress?: AiProgress,
  preferredProvider: 'auto' | AiProvider = 'auto',
): Promise<T> {
  const openAiKey = process.env.OPENAI_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  let primaryError: Error | null = null;

  const providerOrder: AiProvider[] = preferredProvider === 'auto' ? ['openai', 'gemini'] : [preferredProvider, preferredProvider === 'openai' ? 'gemini' : 'openai'];
  const primaryProvider = providerOrder[0];
  if (primaryProvider === 'openai' && openAiKey) {
    try {
      onProgress?.({ stage: 'primary', provider: 'openai', message: 'OpenAI is reviewing channel metrics and preparing the structured audit.' });
      const content = await requestWithRetry('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${openAiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemInstruction + '\\nReturn valid JSON matching this schema: ' + JSON.stringify(schema) },
            { role: 'user', content: input },
          ],
        }),
      }, 'openai', onProgress);
      return JSON.parse(content) as T;
    } catch (error) {
      primaryError = error instanceof Error ? error : new Error(String(error));
      onProgress?.({ stage: 'fallback', provider: 'gemini', message: 'OpenAI is unavailable. Switching to Gemini automatically.' });
    }
  } else if (primaryProvider === 'gemini') {
    onProgress?.({ stage: 'primary', provider: 'gemini', message: 'Gemini is the selected AI provider.' });
  } else {
    onProgress?.({ stage: 'fallback', provider: 'gemini', message: 'OPENAI_API_KEY is not configured. Using Gemini fallback.' });
  }

  if (primaryProvider === 'gemini' && geminiKey && geminiKey !== 'MY_GEMINI_API_KEY') {
    const content = await requestWithRetry(
      `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || 'gemini-2.5-flash'}:generateContent?key=${encodeURIComponent(geminiKey)}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ systemInstruction: { parts: [{ text: systemInstruction }] }, contents: [{ role: 'user', parts: [{ text: input + '\\nReturn valid JSON matching this schema: ' + JSON.stringify(schema) }] }], generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.2 } }) }, 'gemini', onProgress);
    return JSON.parse(content) as T;
  }

  if (!geminiKey || geminiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(primaryError
      ? `OpenAI failed and GEMINI_API_KEY is not configured. ${primaryError.message}`
      : 'Add OPENAI_API_KEY (primary) and GEMINI_API_KEY (fallback) to your environment variables.');
  }

  const content = await requestWithRetry(
    `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || 'gemini-2.5-flash'}:generateContent?key=${encodeURIComponent(geminiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: 'user', parts: [{ text: input + '\\nReturn valid JSON matching this schema: ' + JSON.stringify(schema) }] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.2 },
      }),
    },
    'gemini',
    onProgress,
  );
  return JSON.parse(content) as T;
}
