// Phase B: Pure AI provider seam for ai-teaching-assistant.
// No Deno or network imports — importable from vitest AND Deno Edge.
// AI_PROVIDER selects the backend: 'gemini' (default) or 'openai'.
// Keys stay server-side (never VITE_*). Pin GEMINI_MODEL / OPENAI_MODEL (no "latest").
// OPENAI_MODEL must be a current reasoning model (for example gpt-6-luna).

import { HttpError } from './httpError.ts';
export { HttpError } from './httpError.ts';

export type AiProviderName = "gemini" | "openai";

export interface ProviderConfig {
  provider: AiProviderName;
  apiKey: string;
  model: string;
}

export interface ProviderEnv {
  AI_PROVIDER?: string | null;
  GEMINI_API_KEY?: string | null;
  GEMINI_MODEL?: string | null;
  OPENAI_API_KEY?: string | null;
  OPENAI_MODEL?: string | null;
}

/**
 * Resolve the configured AI provider. Throws HttpError:
 *  500 AI_PROVIDER_UNSUPPORTED when AI_PROVIDER names an unimplemented backend,
 *  503 AI_PROVIDER_UNCONFIGURED when the provider API key is missing,
 *  500 AI_PROVIDER_MISCONFIGURED when the model is missing (never defaulted).
 */
export function resolveProviderConfig(env: ProviderEnv): ProviderConfig {
  const raw = (env.AI_PROVIDER ?? "").trim().toLowerCase();
  const providerName: AiProviderName = raw === "" ? "gemini" : (raw as AiProviderName);

  if (providerName !== "gemini" && providerName !== "openai") {
    throw new HttpError(
      500,
      "AI_PROVIDER_UNSUPPORTED",
      `Unsupported AI provider "${env.AI_PROVIDER}". Supported: gemini, openai.`,
    );
  }

  if (providerName === "openai") {
    const apiKey = (env.OPENAI_API_KEY ?? "").trim();
    if (!apiKey) {
      throw new HttpError(
        503,
        "AI_PROVIDER_UNCONFIGURED",
        "AI provider is not configured: OPENAI_API_KEY is missing. Set it via Supabase secrets and redeploy.",
      );
    }
    const model = (env.OPENAI_MODEL ?? "").trim();
    if (!model) {
      throw new HttpError(
        500,
        "AI_PROVIDER_MISCONFIGURED",
        "AI provider model is not configured: OPENAI_MODEL is missing. Set it via Supabase secrets and redeploy.",
      );
    }
    return { provider: "openai", apiKey, model };
  }

  const apiKey = (env.GEMINI_API_KEY ?? "").trim();
  if (!apiKey) {
    throw new HttpError(
      503,
      "AI_PROVIDER_UNCONFIGURED",
      "AI provider is not configured: GEMINI_API_KEY is missing. Set it via Supabase secrets and redeploy.",
    );
  }

  const model = (env.GEMINI_MODEL ?? "").trim();
  if (!model) {
    throw new HttpError(
      500,
      "AI_PROVIDER_MISCONFIGURED",
      "AI provider model is not configured: GEMINI_MODEL is missing. Set it via Supabase secrets and redeploy.",
    );
  }

  return { provider: "gemini", apiKey, model };
}

/** Map a provider transport failure to an HTTP 500 provider error. */
export function geminiTransportError(detail: string): HttpError {
  return new HttpError(500, "AI_PROVIDER_ERROR", `AI provider request failed: ${detail}`);
}

/** Map a malformed/unexpected payload to an HTTP 500 output error. */
export function invalidAiOutputError(detail: string): HttpError {
  return new HttpError(500, "AI_INVALID_OUTPUT", `AI provider returned an unexpected payload: ${detail}`);
}

/** Read every supported provider secret without changing the chosen provider. */
export function resolveProviderFromSecrets(read: (name: string) => string | undefined): ProviderConfig {
  return resolveProviderConfig({
    AI_PROVIDER: read('AI_PROVIDER'),
    GEMINI_API_KEY: read('GEMINI_API_KEY'), GEMINI_MODEL: read('GEMINI_MODEL'),
    OPENAI_API_KEY: read('OPENAI_API_KEY'), OPENAI_MODEL: read('OPENAI_MODEL'),
  });
}

const OPENAI_REASONING_HEADROOM_TOKENS = 2000;

/** Pure, injected transport boundary; no Deno imports or retry/synthetic seam. */
export async function callProviderJson(
  cfg: ProviderConfig,
  prompt: string,
  photoDataUrl?: string | string[] | null,
  maxOutputTokens?: number,
  fetcher: typeof fetch = globalThis.fetch,
  timeoutMs = 30000,
): Promise<unknown> {
  const signal = AbortSignal.timeout(timeoutMs);
  const photos = (Array.isArray(photoDataUrl) ? photoDataUrl : photoDataUrl ? [photoDataUrl] : []);
  let response: Response;
  try {
    if (cfg.provider === 'openai') {
      response = await fetcher('https://api.openai.com/v1/chat/completions', {
        method: 'POST', signal,
        headers: { Authorization: `Bearer ${cfg.apiKey}`, 'Content-Type': 'application/json' },
        // Current OpenAI models reason before answering. Reasoning is kept low for
        // speed and cost, and its tokens count against the limit, so the caller's
        // visible-output limit gets fixed headroom.
        body: JSON.stringify({ model: cfg.model, response_format: { type: 'json_object' },
          reasoning_effort: 'low',
          ...(maxOutputTokens ? { max_completion_tokens: maxOutputTokens + OPENAI_REASONING_HEADROOM_TOKENS } : {}),
          messages: [{ role: 'user', content: photos.length
            ? [{ type: 'text', text: prompt }, ...photos.map((url) => ({ type: 'image_url', image_url: { url } }))]
            : prompt }],
        }),
      });
    } else {
      const parts: Array<Record<string, unknown>> = [{ text: prompt }];
      for (const photo of photos) parts.push({ inline_data: {
        mime_type: photo.slice(5, photo.indexOf(';')) || 'image/jpeg',
        data: photo.slice(photo.indexOf(',') + 1),
      } });
      response = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent?key=${cfg.apiKey}`, {
        method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts }], generationConfig: {
          responseMimeType: 'application/json', temperature: 0.2,
          ...(maxOutputTokens ? { maxOutputTokens } : {}),
        } }),
      });
    }
  } catch (error) {
    // Never return a raw fetch exception: it can include the URL/API key.
    const timeout = error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name);
    throw geminiTransportError(timeout ? 'request timed out' : 'network request failed');
  }
  if (!response.ok) throw geminiTransportError(`HTTP ${response.status}`);
  let envelope: any;
  try { envelope = await response.json(); }
  catch {
    if (signal.aborted) throw geminiTransportError('request timed out');
    throw invalidAiOutputError('provider response was not valid JSON');
  }
  const rawText = cfg.provider === 'openai'
    ? envelope?.choices?.[0]?.message?.content
    : Array.isArray(envelope?.candidates?.[0]?.content?.parts)
      ? envelope.candidates[0].content.parts.filter((part: any) => part.thought !== true && typeof part.text === 'string').map((part: any) => part.text).join('')
      : null;
  if (typeof rawText !== 'string' || !rawText.trim()) throw invalidAiOutputError('provider returned no content text');
  try { return JSON.parse(rawText); }
  catch { throw invalidAiOutputError('provider content was not valid JSON'); }
}

/**
 * Speech to text with OpenAI (the audio is sent once and not kept). The model is
 * configured by OPENAI_TRANSCRIBE_MODEL; it is never assumed.
 */
export async function transcribeAudio(
  cfg: ProviderConfig,
  model: string | undefined | null,
  audioDataUrl: string,
  prompt: string,
  fetcher: typeof fetch = globalThis.fetch,
): Promise<string> {
  if (cfg.provider !== 'openai') throw new HttpError(501, 'AI_TRANSCRIBE_UNSUPPORTED', 'Voice notes need the OpenAI provider.');
  const chosen = (model ?? '').trim();
  if (!chosen) throw new HttpError(503, 'AI_TRANSCRIBE_UNCONFIGURED', 'Voice notes are not set up: OPENAI_TRANSCRIBE_MODEL is missing.');
  const comma = audioDataUrl.indexOf(',');
  const mime = audioDataUrl.slice(5, audioDataUrl.indexOf(';'));
  const ext = ({ 'audio/webm': 'webm', 'audio/mp4': 'mp4', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/x-m4a': 'm4a', 'audio/m4a': 'm4a' } as Record<string, string>)[mime] ?? 'webm';
  const binary = atob(audioDataUrl.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: mime }), `note.${ext}`);
  form.append('model', chosen);
  if (prompt) form.append('prompt', prompt);
  let response: Response;
  try {
    response = await fetcher('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST', signal: AbortSignal.timeout(90000), headers: { Authorization: `Bearer ${cfg.apiKey}` }, body: form,
    });
  } catch (error) {
    const timeout = error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name);
    throw geminiTransportError(timeout ? 'request timed out' : 'network request failed');
  }
  if (!response.ok) throw geminiTransportError(`HTTP ${response.status}`);
  let body: any;
  try { body = await response.json(); } catch { throw invalidAiOutputError('transcription was not valid JSON'); }
  if (typeof body?.text !== 'string') throw invalidAiOutputError('transcription had no text');
  return body.text.trim();
}

export interface AiHealthCheck { name: string; ok: boolean; problem?: string }

/**
 * Checks that the AI key and models are accepted, without generating anything
 * (model look-ups are free). Used to warn school admin before teachers hit errors.
 */
export async function checkAiHealth(
  read: (name: string) => string | undefined,
  fetcher: typeof fetch = globalThis.fetch,
): Promise<AiHealthCheck[]> {
  let cfg: ProviderConfig;
  try { cfg = resolveProviderFromSecrets(read); }
  catch (e) { return [{ name: 'AI writing', ok: false, problem: e instanceof HttpError ? e.message : 'The AI provider is not set up.' }]; }
  const lookup = async (model: string): Promise<{ ok: boolean; problem?: string }> => {
    try {
      const response = cfg.provider === 'openai'
        ? await fetcher(`https://api.openai.com/v1/models/${encodeURIComponent(model)}`, { headers: { Authorization: `Bearer ${cfg.apiKey}` }, signal: AbortSignal.timeout(15000) })
        : await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}?key=${cfg.apiKey}`, { signal: AbortSignal.timeout(15000) });
      if (response.ok) return { ok: true };
      if (response.status === 401 || response.status === 403) return { ok: false, problem: 'The AI key was rejected. It may have expired or been deleted.' };
      if (response.status === 404) return { ok: false, problem: `The model "${model}" was not found for this key.` };
      if (response.status === 429) return { ok: false, problem: 'The AI account is out of credit or over its limit.' };
      return { ok: false, problem: `The AI provider answered with an error (HTTP ${response.status}).` };
    } catch { return { ok: false, problem: 'The AI provider could not be reached.' }; }
  };
  const checks: AiHealthCheck[] = [{ name: 'AI writing (worksheets, reading and checking plans, notes from photos)', ...(await lookup(cfg.model)) }];
  if (cfg.provider === 'openai') {
    const voice = (read('OPENAI_TRANSCRIBE_MODEL') ?? '').trim();
    checks.push(voice ? { name: 'Voice notes', ...(await lookup(voice)) } : { name: 'Voice notes', ok: false, problem: 'OPENAI_TRANSCRIBE_MODEL is not set.' });
  }
  return checks;
}
