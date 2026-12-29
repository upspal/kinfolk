// TEST DOUBLE, never used by the app. Enforces the request contract from the
// official sarvamai SDK and returns fixed answers, so the functions' wiring,
// validation and fallbacks can be tested without a key. It says nothing about
// how good the real models are. Also stands in for Expo's push endpoint.
import { createServer } from 'node:http';

export const PORT = 9797;
export const state = { polls: 0, fail: new Set<string>(), llm: null as unknown, prism: ['task', 0.95, 0.03] as [string, number, number], calls: [] as { path: string; body: any }[], pushes: [] as any[] };

export function start() {
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const raw = Buffer.concat(chunks);
    const path = req.url!;
    const send = (code: number, body: unknown) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
    const bad = (message: string) => send(400, { error: { code: 'invalid_request_error', message } });
    if (path === '/push') { const b = JSON.parse(raw.toString()); state.pushes.push(...b); return send(200, { data: b.map(() => ({ status: 'ok' })) }); }
    if (req.headers['api-subscription-key'] !== 'test-key') return send(403, { error: { code: 'invalid_api_key_error', message: 'bad key' } });

    if (path === '/doc-ai/v1/job/job-1/status') return send(200, { job_id: 'job-1', status: state.polls++ ? 'completed' : 'running' });
    if (path === '/doc-ai/v1/job/job-1/results') return send(200, { documents: [{ pages: [{ blocks: [{ text: 'दूध 2 packet', reading_order: 2 }, { text: 'आटा 5 kg', reading_order: 1 }] }] }] });
    let body: any;
    if (path === '/doc-ai/v1/job/parse') {
      const form: any = await new Response(raw, { headers: { 'Content-Type': req.headers['content-type']! } }).formData();
      if (!(form.get('file') as File)?.size || !/\.(jpe?g|png)$/.test((form.get('file') as File).name)) return bad('file');
      if (!/^[a-z]{2}-IN$/.test(form.get('language')) || !['printed', 'handwritten', 'mixed'].includes(form.get('content_type')) || form.get('output_format') !== 'md') return bad('options');
      state.calls.push({ path, body: { language: form.get('language') } }); state.polls = 0;
      return state.fail.has(path) ? send(500, {}) : send(200, { job_id: 'job-1', status: 'pending' });
    }
    if (path === '/v2/dictate' || path === '/voices/clone') {
      const form: any = await new Response(raw, { headers: { 'Content-Type': req.headers['content-type']! } }).formData();
      const file = form.get(path === '/v2/dictate' ? 'file' : 'ref_audio') as File;
      if (!file?.size) return bad('audio');
      const text = async (k: string) => { const v = form.get(k); return v instanceof File ? await v.text() : v; };
      body = { size: file.size, text: await text('text'), language_code: await text('language_code'), style: await text('style'), vocabulary: await text('vocabulary') };
      if (path === '/voices/clone' && (!body.text || body.text.length > 1000 || form.get('voice_id') || !/^[a-z]{2}-IN$/.test(body.language_code) || form.get('output_audio_codec') !== 'mp3' || form.get('speech_sample_rate') !== '48000')) return bad('clone');
    } else if (path === '/speech-to-text') {
      const form: any = await new Response(raw, { headers: { "Content-Type": req.headers["content-type"]! } }).formData();
      body = Object.fromEntries(form.entries());
      if (!(form.get('file') instanceof File) || !(form.get('file') as File).size) return bad('file');
      if (!['saaras:v3', 'saaras:v4'].includes(body.model)) return bad('model');
      if (!['transcribe', 'translate', 'verbatim', 'translit', 'codemix'].includes(body.mode)) return bad('mode');
    } else body = JSON.parse(raw.toString());
    state.calls.push({ path, body });
    if (state.fail.has(path)) return send(500, { error: { code: 'internal_server_error', message: 'boom' } });

    if (path === '/speech-to-text') return send(200, { request_id: 'r', transcript: 'बेटा, शाम को आते वक्त मेरी medicines ले आना।', language_code: 'hi-IN' });
    if (path === '/v2/dictate') return send(200, { request_id: 'r', text: 'बेटा, शाम को आते वक्त मेरी medicines ले आना।', transcript: 'बेटा, उम्म, सुबह, नहीं, शाम को आते वक्त मेरी medicines ले आना।', degraded: null });
    if (path === '/voices/clone') return send(200, { request_id: 'r', audio: Buffer.from('maa').toString('base64') });
    if (path === '/v2/embeddings') {
      if (body.model !== 'embeddinggemma-2' || !Array.isArray(body.input) || !body.input.every((t: string) => t.startsWith('task: sentence similarity | query: '))) return bad('input');
      // One direction for flowers, one for everything else. Deliberately out of order: callers must use `index`.
      return send(200, { data: body.input.map((t: string, index: number) => ({ index, embedding: /flower|फूल|गुड़हल/i.test(t) ? [1, 0] : [0, 1] })).reverse() });
    }
    if (path === '/translate') {
      if (!['mayura:v1', 'sarvam-translate:v1'].includes(body.model) || (body.model !== 'mayura:v1' && (body.mode !== 'formal' || body.source_language_code === 'auto')) || !body.input || body.input.length > 1000) return bad('input');
      if (!/^([a-z]{2}-IN|auto)$/.test(body.source_language_code) || !/^[a-z]{2}-IN$/.test(body.target_language_code)) return bad('language');
      return send(200, { translated_text: `[${body.target_language_code}] ${body.input}`, source_language_code: 'hi-IN' });
    }
    if (path === '/text-to-speech') {
      if (!body.text || body.text.length > 2500 || !body.language_code || body.target_language_code) return bad('text');
      if (body.model !== 'bulbul:v4-flash' || !/^[a-z]+_[a-z]+_[a-z_]+$/.test(body.speaker)) return bad('speaker'); // speakers are model-specific
      return send(200, { audios: [Buffer.from('mp3').toString('base64')] });
    }
    if (path === '/v2/systemone') {
      const q = body.questions;
      if (body.model !== 'sarvam-prism' || typeof body.state !== 'string' || q?.kind?.type !== 'choice' || Object.keys(q.kind.criteria).length < 2 || q?.health?.type !== 'noul' || !q.health.instructions) return bad('questions');
      const [choice, p, noul] = state.prism;
      return send(200, { model: body.model, answers: { kind: { type: 'choice', choice, confidence: p, probabilities: { task: 0, message: 0, neither: 0, [choice]: p } }, health: { type: 'noul', noul } }, usage: { input_tokens: 148, output_tokens: 0 } });
    }
    if (path === '/v1/chat/completions' || path === '/v2/chat/completions') {
      if (path[2] === '1' && !body.model.startsWith('sarvam-105b')) return bad('model');
      if (body.response_format?.type !== 'json_schema' || !body.response_format.json_schema?.schema) return bad('response_format');
      return send(200, { choices: [{ message: { role: 'assistant', content: JSON.stringify(state.llm) } }] });
    }
    send(404, { error: { code: 'not_found_error', message: path } });
  });
  return new Promise<() => void>((r) => server.listen(PORT, '0.0.0.0', () => r(() => { server.closeAllConnections(); server.close(); })));
}
