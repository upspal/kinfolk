// The ONLY place Kinfolk talks to Sarvam AI. Contracts verified against the
// live OpenAPI spec and the official SDK (see docs/SARVAM.md).
// Auth header: `api-subscription-key`. The key never leaves the server.
import { carefulPrompt, carefulSchema, dayIn, keepsDay } from './days.ts';
import { inScript, NAMES } from './languages.ts';
import { isMixed, mixedPrompt } from './mixed.ts';
import { readerFor } from './voices.ts';

export type AiErrorCode = 'ai_not_configured' | 'ai_unavailable' | 'ai_busy' | 'ai_bad_response';
export class AiError extends Error {
  code: AiErrorCode;
  constructor(code: AiErrorCode, detail = '') { super(detail || code); this.code = code; }
}

type Getter = (name: string) => string | undefined;
type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/** Languages both Mayura and Bulbul accept. */
export const LANGUAGES = ['bn-IN', 'en-IN', 'gu-IN', 'hi-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'od-IN', 'pa-IN', 'ta-IN', 'te-IN'];

export function createSarvam(env: Getter, fetcher: FetchLike = fetch) {
  const key = env('SARVAM_API_KEY');
  const base = (env('SARVAM_BASE_URL') || 'https://api.sarvam.ai').replace(/\/$/, '');

  async function post(path: string, body: FormData | object | null, timeoutMs: number): Promise<any> {
    if (!key) throw new AiError('ai_not_configured');
    const isForm = body instanceof FormData;
    let res: Response;
    try {
      res = await fetcher(base + path, {
        method: body ? 'POST' : 'GET',
        headers: { 'api-subscription-key': key, ...(isForm || !body ? {} : { 'Content-Type': 'application/json' }) },
        body: isForm ? body : body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      throw new AiError('ai_unavailable', `${path}: ${(e as Error).name}`);
    }
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      const detail = `${path} ${res.status} ${err?.error?.code ?? ''} ${err?.error?.message ?? ''}`.trim();
      if (res.status === 429) throw new AiError('ai_busy', detail);
      if (res.status === 401 || res.status === 403) throw new AiError('ai_not_configured', detail);
      throw new AiError('ai_unavailable', detail);
    }
    return await res.json().catch(() => { throw new AiError('ai_bad_response', path); });
  }

  return {
    configured: Boolean(key),

    /** Saaras. REST accepts clips up to 30 seconds. */
    async transcribe(audio: Blob, filename: string, language = 'unknown'): Promise<{ text: string; language: string | null }> {
      const form = new FormData();
      form.append('file', audio, filename);
      form.append('model', env('SARVAM_STT_MODEL') || 'saaras:v4');
      form.append('mode', 'codemix'); // keeps "medicines" in Latin and Hindi in Devanagari
      form.append('language_code', language);
      const r = await post('/speech-to-text', form, 25_000);
      if (typeof r?.transcript !== 'string') throw new AiError('ai_bad_response', 'transcript missing');
      return { text: r.transcript.trim(), language: r.language_code ?? null };
    },

    /**
     * Dictate: what the person meant to say, without fillers, repeats or the first half of "Tuesday, no, Wednesday".
     * Saaras steps in if it fails. Voice messages use Saaras directly, because they should show what was really said.
     */
    async dictate(audio: Blob, filename: string, names: string[] = []): Promise<string> {
      const form = new FormData();
      form.append('file', audio, filename);
      form.append('mode', 'codemix');
      form.append('style', new Blob([JSON.stringify({ preset: 'clean' })], { type: 'application/json' }));
      const words = [...new Set(names.map((n) => n.trim().slice(0, 64)).filter(Boolean))].map((word) => ({ word }));
      if (words.length) form.append('vocabulary', new Blob([JSON.stringify(words)], { type: 'application/json' }));
      try {
        const r = await post('/v2/dictate', form, 20_000);
        if (typeof r?.text !== 'string') throw new AiError('ai_bad_response', 'text missing');
        return r.text.trim();
      } catch (e) {
        if (e instanceof AiError && e.code === 'ai_not_configured') throw e;
        console.error('dictate', (e as Error).message);
        return (await this.transcribe(audio, filename)).text;
      }
    },

    /** Instant voice cloning. The sample goes with this one request; no voice is saved. Returns base64 MP3. */
    async speakLike(sample: Blob, filename: string, text: string, language: string): Promise<string> {
      const form = new FormData();
      form.append('ref_audio', sample, filename);
      form.append('text', text.slice(0, 1000));
      form.append('language_code', language);
      form.append('output_audio_codec', 'mp3');
      form.append('speech_sample_rate', '48000'); // left out, the voice comes back at 22 kHz and sounds dull
      const r = await post('/voices/clone', form, 40_000), audio = r?.audio_b64 ?? r?.audio;
      if (typeof audio !== 'string' || !audio) throw new AiError('ai_bad_response', 'audio missing');
      return audio;
    },

    /** Meaning as numbers (EmbeddingGemma 2 on Token Factory). Unit length, so a dot product compares two texts in any languages. */
    async embed(texts: string[]): Promise<number[][]> {
      const out: number[][] = [];
      for (let i = 0; i < texts.length; i += 50) {
        // In live checks this prefix found the right memory first more often than the search ones.
        const input = texts.slice(i, i + 50).map((t) => `task: sentence similarity | query: ${t}`);
        const r = await post('/v2/embeddings', { model: 'embeddinggemma-2', input }, 20_000);
        if (!Array.isArray(r?.data) || r.data.length !== input.length) throw new AiError('ai_bad_response', 'embeddings missing');
        out.push(...r.data.slice().sort((a: any, b: any) => a.index - b.index).map((d: any) => d.embedding));
      }
      return out;
    },

    /** Document AI (Sarvam Vision). Reads a photographed page, printed or handwritten; about four seconds for one page. */
    async readPage(image: Blob, filename: string, language: string): Promise<string> {
      const form = new FormData();
      form.append('file', image, filename);
      form.append('language', language);
      form.append('content_type', 'mixed');
      form.append('output_format', 'md');
      const job = (await post('/doc-ai/v1/job/parse', form, 20_000))?.job_id;
      if (typeof job !== 'string' || !/^[\w-]+$/.test(job)) throw new AiError('ai_bad_response', 'job_id missing');
      for (const stop = Date.now() + 40_000; ; ) {
        const { status } = await post(`/doc-ai/v1/job/${job}/status`, null, 10_000);
        if (status === 'completed' || status === 'partially_completed') break;
        if (status === 'failed' || status === 'rejected' || Date.now() > stop) throw new AiError('ai_unavailable', `page ${status}`);
        await new Promise((r) => setTimeout(r, 1000));
      }
      const r = await post(`/doc-ai/v1/job/${job}/results`, null, 15_000);
      if (!Array.isArray(r?.documents)) throw new AiError('ai_bad_response', 'documents missing');
      return r.documents.flatMap((d: any) => d.pages ?? []).flatMap((p: any) => p.blocks ?? [])
        .sort((a: any, b: any) => (a.reading_order ?? 0) - (b.reading_order ?? 0))
        .map((b: any) => (typeof b.text === 'string' ? b.text : '')).join('\n').trim();
    },

    /**
     * With a known source language, sarvam-translate is used first: in live checks it handled
     * mixed Hindi-English far better. Mayura covers unknown sources (romanised Hindi) and failures.
     * A line that names "परसों" is checked, and translated again if the day was lost.
     */
    async translate(text: string, target: string, source = 'auto'): Promise<string> {
      const primary = env('SARVAM_TRANSLATE_MODEL') || 'sarvam-translate:v1';
      const run = async (model: string) => {
        const mayura = model.startsWith('mayura'), out: string[] = [];
        for (const input of splitText(text, 1000)) {
          const r = await post('/translate', {
            input, source_language_code: source, target_language_code: target, model, mode: mayura ? 'modern-colloquial' : 'formal',
          }, 15_000);
          if (typeof r?.translated_text !== 'string' || !r.translated_text.trim()) throw new AiError('ai_bad_response', 'translated_text missing');
          out.push(r.translated_text.trim());
        }
        return out.join(' ');
      };
      const usual = async () => {
        if (source === 'auto' || primary.startsWith('mayura')) return await run('mayura:v1');
        try { return await run(primary); } catch (e) {
          if (e instanceof AiError && e.code === 'ai_not_configured') throw e;
          return await run('mayura:v1');
        }
      };
      const lang = target.slice(0, 2), short = text.length <= 600, day = short ? dayIn(text) : null;
      const sound = (line: unknown): line is string => typeof line === 'string' && line.trim().length > 1 && line.length <= text.length * 4 + 80 && inScript(line, lang);
      const whole = async () => { // null when the model is slow, away or wrong: Translate then does it, as for every other line
        try {
          const line = (await this.structured(mixedPrompt(lang), text, 'line', carefulSchema, ['deepseekv4.1-flash-1017'], 6_000) as { translation?: unknown })?.translation;
          return sound(line) ? line.trim() : null;
        } catch (e) { console.error('mixed', (e as Error).message); return null; }
      };
      const first = (short && lang in NAMES && isMixed(text) ? await whole() : null) ?? await usual();
      if (!day || !(lang in NAMES) || keepsDay(first, lang, day)) return first;
      for (const model of ['deepseekv4.1-flash-1017', 'sarvam-105b']) {
        try {
          const line = (await this.structured(carefulPrompt(lang, day), text, 'line', carefulSchema, [model]) as { translation?: unknown })?.translation;
          if (sound(line) && keepsDay(line, lang, day)) return line.trim();
        } catch (e) { console.error('day', model, (e as Error).message); }
      }
      return first;
    },

    /** Bulbul, in the given voice (see voices.ts). Returns base64 MP3. */
    async speak(text: string, language: string, voice?: string | null, pace = 0.9): Promise<string> {
      const r = await post('/text-to-speech', {
        text: text.slice(0, 2500), language_code: language,
        model: env('SARVAM_TTS_MODEL') || 'bulbul:v4-flash', speaker: env('SARVAM_TTS_SPEAKER') || voice || readerFor(language.slice(0, 2)),
        pace, output_audio_codec: 'mp3', speech_sample_rate: 48000,
      }, 25_000);
      if (typeof r?.audios?.[0] !== 'string') throw new AiError('ai_bad_response', 'audio missing');
      return r.audios.join('');
    },

    /** Sarvam Prism. Answers fixed questions about a text with probabilities. Nothing is generated. */
    async decide(state: string, questions: object): Promise<Record<string, any>> {
      const r = await post('/v2/systemone', { model: 'sarvam-prism', state, questions }, 5_000);
      if (!r?.answers || typeof r.answers !== 'object') throw new AiError('ai_bad_response', 'answers missing');
      return r.answers;
    },

    /**
     * Structured output. Tries the primary model, then the fallback.
     * `sarvam-105b` is served on /v1; Token Factory models (DeepSeek and others) on /v2.
     * The result is still untrusted: callers must validate it. `models` changes who is asked, and in what order.
     */
    async structured(system: string, user: string, name: string, schema: object, models?: string[], wait = 20_000): Promise<unknown> {
      const primary = env('SARVAM_LLM_MODEL') || 'deepseekv4.1-flash-1017';
      const fallback = env('SARVAM_LLM_FALLBACK_MODEL') ?? 'sarvam-105b';
      let last: unknown;
      for (const model of models ?? [...new Set([primary, fallback].filter(Boolean))]) {
        const own = model.startsWith('sarvam-');
        try {
          const r = await post(own ? '/v1/chat/completions' : '/v2/chat/completions', {
            model, temperature: 0.1, max_tokens: 900,
            reasoning_effort: own ? null : 'none', // extraction does not need a reasoning trace
            messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
            response_format: { type: 'json_schema', json_schema: { name, schema, strict: true } },
          }, wait);
          return parseJson(r?.choices?.[0]?.message?.content);
        } catch (e) {
          last = e;
          if (e instanceof AiError && e.code === 'ai_not_configured') throw e;
        }
      }
      throw last;
    },
  };
}

export function parseJson(content: unknown): unknown {
  if (typeof content !== 'string') throw new AiError('ai_bad_response', 'no content');
  const a = content.indexOf('{'), b = content.lastIndexOf('}');
  try { return JSON.parse(content.slice(a, b + 1)); } catch { throw new AiError('ai_bad_response', 'invalid JSON'); }
}

export function splitText(text: string, max: number): string[] {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    const slice = rest.slice(0, max);
    const end = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('। '), slice.lastIndexOf('? '), slice.lastIndexOf('\n'));
    const cut = end > max * 0.4 ? end + 1 : Math.max(slice.lastIndexOf(' '), 1) || max;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}
