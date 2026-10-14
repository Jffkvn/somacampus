import { describe, expect, it, vi } from 'vitest';
import { HttpError as GuardHttpError } from '../../supabase/functions/ai-teaching-assistant/guard';
import { resolveProviderConfig } from '../../supabase/functions/ai-teaching-assistant/provider';
import * as providerApi from '../../supabase/functions/ai-teaching-assistant/provider';

const providerFunctions = providerApi as unknown as {
  resolveProviderFromSecrets: (read: (name: string) => string | undefined) => ReturnType<typeof resolveProviderConfig>;
  callProviderJson: (cfg: ReturnType<typeof resolveProviderConfig>, prompt: string, photo?: string | null, maxOutputTokens?: number, fetcher?: typeof fetch) => Promise<unknown>;
};

describe('edge provider error contract', () => {
  it('returns the same typed HTTP error caught by the Edge handler for missing OpenAI configuration', () => {
    let failure: unknown;
    try { resolveProviderConfig({ AI_PROVIDER: 'openai', GEMINI_API_KEY: 'irrelevant', GEMINI_MODEL: 'irrelevant' }); }
    catch (error) { failure = error; }
    expect(failure).toBeInstanceOf(GuardHttpError);
    expect(failure).toMatchObject({ status: 503, code: 'AI_PROVIDER_UNCONFIGURED' });
  });
});


describe('configured provider transport contract', () => {
  const gemini = { provider: 'gemini' as const, apiKey: 'server-key', model: 'configured-model' };
  const openai = { ...gemini, provider: 'openai' as const };
  it('classifies the observed default Gemini missing-key condition as a typed503', () => {
    let failure: unknown;
    try { providerFunctions.resolveProviderFromSecrets(() => undefined); } catch (error) { failure = error; }
    expect(failure).toBeInstanceOf(GuardHttpError); expect(failure).toMatchObject({ status: 503, code: 'AI_PROVIDER_UNCONFIGURED' });
  });
  it('never returns a raw network exception that may contain provider secrets', async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error('Could not fetch https://provider.example?key=private-secret'));
    const failure = await providerFunctions.callProviderJson(gemini, 'Prompt', null, undefined, fetcher).catch((error) => error);
    expect(failure).toMatchObject({ code: 'AI_PROVIDER_ERROR' }); expect((failure as GuardHttpError).message).not.toContain('private-secret');
  });
  it('reads OpenAI key and model from the existing secret configuration', () => {
    const secrets: Record<string, string> = { AI_PROVIDER: 'openai', OPENAI_API_KEY: 'private-test-key', OPENAI_MODEL: 'pinned-model' };
    expect(providerFunctions.resolveProviderFromSecrets((name) => secrets[name])).toEqual({ provider: 'openai', apiKey: 'private-test-key', model: 'pinned-model' });
  });
  it('parses the Gemini JSON text and preserves bounded timeout/output limits', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ title: 'Worksheet' }) }] } }] })));
    expect(await providerFunctions.callProviderJson(gemini, 'Prepare a worksheet.', null, 3500, fetcher)).toEqual({ title: 'Worksheet' });
    const [url, options] = fetcher.mock.calls[0];
    expect(url).toContain('generativelanguage.googleapis.com'); expect(options.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(options.body).generationConfig.maxOutputTokens).toBe(3500);
  });
  it('parses OpenAI choices instead of incorrectly expecting Gemini candidates', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ title: 'OpenAI worksheet' }) } }] })));
    expect(await providerFunctions.callProviderJson(openai, 'Prepare a worksheet.', null, 3500, fetcher)).toEqual({ title: 'OpenAI worksheet' });
    const [url, options] = fetcher.mock.calls[0];
    expect(url).toBe('https://api.openai.com/v1/chat/completions'); expect(options.headers.Authorization).toBe('Bearer server-key');
    expect(JSON.parse(options.body).messages[0].content).toBe('Prepare a worksheet.');
    // Current OpenAI models: low reasoning, and the limit name they accept with reasoning headroom.
    expect(JSON.parse(options.body)).toMatchObject({ reasoning_effort: 'low', max_completion_tokens: 5500 });
    expect(JSON.parse(options.body)).not.toHaveProperty('max_tokens');
  });
  it('uses visible Gemini text parts rather than a hidden reasoning part', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'internal reasoning', thought: true }, { text: '{"title":' }, { text: '"Worksheet"}' }] } }] })));
    expect(await providerFunctions.callProviderJson(gemini, 'Prompt', null, undefined, fetcher)).toEqual({ title: 'Worksheet' });
  });
  it('fails honestly on HTTP errors without returning a synthetic draft', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('Rate limited', { status: 429, statusText: 'Too Many Requests' }));
    await expect(providerFunctions.callProviderJson(gemini, 'Prompt', null, undefined, fetcher)).rejects.toMatchObject({ status: 500, code: 'AI_PROVIDER_ERROR' });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('maps a timeout to a typed provider error without sleeping or retrying', async () => {
    const fetcher = vi.fn().mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));
    await expect(providerFunctions.callProviderJson(openai, 'Prompt', null, undefined, fetcher)).rejects.toMatchObject({ code: 'AI_PROVIDER_ERROR' });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('rejects malformed JSON and empty/refused provider output', async () => {
    for (const body of ['bad envelope', JSON.stringify({ choices: [{ message: { content: 'not JSON' } }] }), JSON.stringify({ choices: [{ message: { content: null, refusal: 'refused' } }] })]) {
      const fetcher = vi.fn().mockResolvedValue(new Response(body));
      await expect(providerFunctions.callProviderJson(openai, 'Prompt', null, undefined, fetcher)).rejects.toMatchObject({ code: 'AI_INVALID_OUTPUT' });
    }
  });
  it('preserves existing image request formats for both providers', async () => {
    const image = 'data:image/png;base64,cGljdHVyZQ==';
    const geminiFetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{}' }] } }] })));
    await providerFunctions.callProviderJson(gemini, 'Prompt', image, undefined, geminiFetch);
    expect(JSON.parse(geminiFetch.mock.calls[0][1].body).contents[0].parts[1].inline_data).toEqual({ mime_type: 'image/png', data: 'cGljdHVyZQ==' });
    const openaiFetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: '{}' } }] })));
    await providerFunctions.callProviderJson(openai, 'Prompt', image, undefined, openaiFetch);
    expect(JSON.parse(openaiFetch.mock.calls[0][1].body).messages[0].content[1]).toEqual({ type: 'image_url', image_url: { url: image } });
  });
});
