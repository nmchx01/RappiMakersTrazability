import 'dotenv/config';
import express from 'express';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { answer, bucketSources, describeOverview, describeSummary, isOverviewQuestion, isPublicSupabaseKey, modelClient, sourceInEnglish, suspiciousQuestion, translateQuery, validRange, type Document, type Evidence } from './rag.js';
import { trazyReply } from './trazy.js';

export const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));
app.use('/api', (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY;
const configured = Boolean(url && isPublicSupabaseKey(key) && !url.includes('YOUR_PROJECT'));
const client = (token: string) => createClient(url!, key!, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { headers: { Authorization: 'Bearer ' + token } },
});

app.get('/api/config', (_req, res) => {
  res.json(configured ? { url, anonKey: key } : { configured: false });
});
app.get('/api/health', (_req, res) => { res.json({ ok: true, configured }); });

async function embedTexts(texts: string[], token: string): Promise<number[][]> {
  const response = await fetch(url + '/functions/v1/availability-embed', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, apikey: key!, 'Content-Type': 'application/json' },
    body: JSON.stringify({ texts }), signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error('No se pudo generar el vector.');
  const { vectors } = await response.json() as { vectors: number[][] };
  if (!Array.isArray(vectors) || vectors.length !== texts.length ||
    vectors.some(v => !Array.isArray(v) || v.length !== 384 || v.some(n => !Number.isFinite(n))))
    throw new Error('Vector inválido.');
  return vectors;
}

async function indexRange(db: SupabaseClient, from: string, to: string, token: string) {
  const { data: count, error: prepareError } = await db.rpc('availability_rag_prepare', { p_from: from, p_to: to });
  if (prepareError) throw new Error('No se pudieron preparar las fuentes.');
  if (Number(count) > 5000) throw new Error('Selecciona un intervalo más corto para consultar el índice.');
  const start = new Date(Math.floor(Date.parse(from) / 3600000) * 3600000).toISOString();
  const deadline = Date.now() + 80000;
  while (true) {
    const { data, error } = await db.from('availability_documents').select('id,content')
      .gte('period_start', start).lt('period_start', to).is('embedding_gte', null).order('period_start').limit(8);
    if (error) throw new Error('No se pudo consultar el índice.');
    if (!data?.length) return;
    if (Date.now() > deadline) throw new Error('El índice se está preparando. Intenta consultar de nuevo.');
    const vectors = await embedTexts(data.map(d => sourceInEnglish(d.content)), token);
    const { error: storeError } = await db.rpc('availability_rag_store_gte', {
      p_docs: data.map((d, i) => ({ ...d, embedding: vectors[i] })),
    });
    if (storeError) throw new Error('No se pudo guardar el índice.');
  }
}

app.post('/api/chat', async (req, res) => {
  if (!configured) { res.status(503).json({ error: 'Supabase no está configurado.' }); return; }
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token) { res.status(401).json({ error: 'Inicia sesión.' }); return; }
  try {
    const db = client(token);
    const { data: auth, error: authError } = await db.auth.getUser(token);
    if (authError || !auth.user) { res.status(401).json({ error: 'Sesión inválida.' }); return; }
    const { data: allowed, error: accessError } = await db.rpc('availability_access');
    if (accessError || !allowed) { res.status(403).json({ error: 'Usuario sin acceso al panel.' }); return; }
    const { question, from, to } = req.body ?? {};
    if (typeof question !== 'string' || !question.trim() || question.length > 1000 || !validRange(from, to)) {
      res.status(400).json({ error: 'Pregunta o intervalo inválido.' }); return;
    }
    const { data: permitted, error: rateError } = await db.rpc('availability_rag_rate_check');
    if (rateError || !permitted) { res.status(429).json({ error: 'Espera un minuto antes de continuar.' }); return; }
    if (suspiciousQuestion(question)) {
      res.status(400).json({ error: 'Solo puedo ayudar con consultas sobre los datos de disponibilidad.' }); return;
    }
    const personalReply = trazyReply(question);
    if (personalReply) { res.json({ answer: personalReply, sources: [] }); return; }
    const { data: summary, error: summaryError } = await db.rpc('availability_exploration', { p_from: from, p_to: to });
    if (summaryError || !summary) throw new Error('No se pudo consultar el resumen.');
    const s = summary.stats;
    const summarySource: Evidence = {
      id: 'interval-summary', period_start: from,
      content: 'Resumen del intervalo UTC ' + from + ' a ' + to + '. Lecturas ' + s.count +
        '. Promedio ' + (s.average == null ? 'sin datos' : Number(s.average).toFixed(2)) + ' tiendas por lectura. Mínimo ' + s.minimum + '. Máximo ' + s.peak +
        '. Hora del máximo UTC ' + summary.peak_time + '. Lecturas en cero ' + s.zeros +
        '. Porcentaje bajo el 10 % del pico ' + s.low_pct + ' %. Porcentaje alto ' + s.high_pct +
        ' %. Intervalos con separación mayor de un minuto ' + summary.gaps + '.',
    };
    const direct = describeSummary(question, summary, from, to);
    if (direct) { res.json({ answer: direct, sources: s.count ? [summarySource] : [] }); return; }
    if (!s.count) { res.json({ answer: 'No hay lecturas en el período seleccionado. Prueba con otro intervalo.', sources: [] }); return; }
    const sources: Evidence[] = [summarySource, ...bucketSources(summary, question)];
    let result = '';
    try {
      const model = modelClient();
      // SQL evidence remains available if vector indexing or translation is slow.
      if (!isOverviewQuestion(question)) try {
        await indexRange(db, from, to, token);
        const query = await translateQuery(question.trim(), model);
        const [vector] = await embedTexts([query], token);
        const { data: docs, error } = await db.rpc('match_availability_gte', { query_embedding: vector, p_from: from, p_to: to });
        if (!error) sources.push(...((docs || []) as Document[]).map(({ id, period_start, content }) => ({ id, period_start, content })));
      } catch { /* Continue with exact interval and chronological SQL evidence. */ }
      result = await answer(question.trim(), sources, model);
    } catch { /* Use the deterministic summary when the model is unavailable. */ }
    const fallback = result || describeOverview(question, summary);
    res.json({ answer: fallback || 'Esta consulta está fuera de los datos de disponibilidad disponibles. Puedes preguntarme por promedios, extremos o tendencias.', sources: fallback ? sources : [] });
  } catch (error) {
    const message = error instanceof Error && (error.message.startsWith('El índice se está preparando') ||
      error.message.startsWith('Selecciona un intervalo más corto') || error.message.startsWith('El administrador debe configurar'))
      ? error.message : 'No se pudo completar la consulta RAG. Intenta de nuevo.';
    res.status(503).json({ error: message });
  }
});
