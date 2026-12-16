export type AiProvider = 'openai' | 'gemini';
export type AiProviderChoice = 'auto' | AiProvider;
export type AiProgress = (event: { stage: string; message: string; provider?: AiProvider }) => void;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function requestJson(url: string, init: RequestInit, provider: AiProvider, onProgress?: AiProgress): Promise<string> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, init);
      const body = await response.json().catch(() => ({})) as any;
      if (!response.ok) {
        const message = body?.error?.message || body?.message || `HTTP ${response.status}`;
        const retryable = [429, 500, 502, 503, 504].includes(response.status);
        if (retryable && attempt < 2) {
          const delay = Math.min(1000 * (2 ** attempt), 5000);
          onProgress?.({ stage: 'retry', provider, message: `${provider} busy; retrying in ${delay / 1000}s.` });
          await sleep(delay);
          continue;
        }
        throw new Error(`${provider} API error (${response.status}): ${message}`);
      }
      const output = provider === 'openai'
        ? body?.choices?.[0]?.message?.content
        : body?.candidates?.[0]?.content?.parts?.map((part: any) => part.text || '').join('');
      if (typeof output !== 'string' || !output.trim()) throw new Error(`${provider} returned an empty response.`);
      return output.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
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
  preferredProvider: AiProviderChoice = 'auto',
): Promise<T> {
  const keys: Record<AiProvider, string | undefined> = {
    openai: process.env.OPENAI_API_KEY,
    gemini: process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY' ? process.env.GEMINI_API_KEY : undefined,
  };
  const order: AiProvider[] = preferredProvider === 'auto'
    ? ['openai', 'gemini']
    : [preferredProvider, preferredProvider === 'openai' ? 'gemini' : 'openai'];
  const errors: string[] = [];
  for (const provider of order) {
    const key = keys[provider];
    if (!key) {
      errors.push(`${provider}: API key not configured`);
      continue;
    }
    try {
      onProgress?.({ stage: 'primary', provider, message: `Generating with ${provider === 'openai' ? 'OpenAI' : 'Gemini'}.` });
      const output = provider === 'openai'
        ? await requestJson('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
              temperature: 0.2,
              response_format: { type: 'json_object' },
              messages: [
                { role: 'system', content: systemInstruction + '\\nReturn valid JSON matching this schema: ' + JSON.stringify(schema) },
                { role: 'user', content: input },
              ],
            }),
          }, provider, onProgress)
        : await requestJson(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(process.env.GEMINI_MODEL || 'gemini-2.5-flash')}:generateContent?key=${encodeURIComponent(key)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemInstruction }] },
              contents: [{ role: 'user', parts: [{ text: input + '\\nReturn valid JSON matching this schema: ' + JSON.stringify(schema) }] }],
              generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.2 },
            }),
          }, provider, onProgress);
      return JSON.parse(output) as T;
    } catch (error) {
      errors.push(`${provider}: ${error instanceof Error ? error.message : String(error)}`);
      onProgress?.({ stage: 'fallback', provider: order.find((candidate) => candidate !== provider), message: `${provider} failed; trying the alternate provider if configured.` });
    }
  }
  throw new Error(`No AI provider completed the request. ${errors.join(' | ')}`);
}

export async function streamTextWithFallback(args: {
  systemInstruction: string;
  input: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  provider?: AiProviderChoice;
  onDelta: (chunk: string) => void;
}) {
  const keys: Record<AiProvider, string | undefined> = {
    openai: process.env.OPENAI_API_KEY,
    gemini: process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY' ? process.env.GEMINI_API_KEY : undefined,
  };
  const order: AiProvider[] = args.provider && args.provider !== 'auto'
    ? [args.provider, args.provider === 'openai' ? 'gemini' : 'openai']
    : ['openai', 'gemini'];
  const errors: string[] = [];
  for (const provider of order) {
    const key = keys[provider];
    if (!key) { errors.push(`${provider}: API key not configured`); continue; }
    try {
      if (provider === 'openai') {
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
            stream: true,
            messages: [
              { role: 'system', content: args.systemInstruction },
              ...args.history.slice(-10).map((item) => ({ role: item.role, content: item.content })),
              { role: 'user', content: args.input },
            ],
          }),
          signal: AbortSignal.timeout(120000),
        });
        if (!response.ok || !response.body) {
          const details = await response.text().catch(() => '');
          throw new Error(`OpenAI API error (${response.status}): ${details.slice(0, 500)}`);
        }
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            const data = line.slice(6).trim();
            if (data === '[DONE]') return;
            try {
              const event = JSON.parse(data) as { choices?: Array<{ delta?: { content?: string } }> };
              const chunk = event.choices?.[0]?.delta?.content;
              if (chunk) args.onDelta(chunk);
            } catch { /* Ignore incomplete SSE frames. */ }
          }
        }
        return;
      }
      const { GoogleGenAI } = await import('@google/genai');
      const client = new GoogleGenAI({ apiKey: key });
      const history = args.history.slice(-10).map((item) => ({
        role: item.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: item.content }],
      }));
      const chat = client.chats.create({
        model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
        history,
        config: { systemInstruction: args.systemInstruction },
      });
      const stream = await chat.sendMessageStream({ message: args.input });
      for await (const chunk of stream) {
        const text = chunk.text;
        if (text) args.onDelta(text);
      }
      return;
    } catch (error) {
      errors.push(`${provider}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  throw new Error(`No AI provider completed the chat. ${errors.join(' | ')}`);
}
