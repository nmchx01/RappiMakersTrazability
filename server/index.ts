import 'dotenv/config';
import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { resolve } from 'node:path';
import { answer, embed, isPublicSupabaseKey, validRange, type Document } from './rag';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY;
const configured = Boolean(url && isPublicSupabaseKey(key) && !url.includes('YOUR_PROJECT'));
const client = (token?: string) => createClient(url!, key!, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: token ? { headers: { Authorization: 'Bearer ' + token } } : undefined,
});

app.get('/api/config', (_req, res) => {
  res.json(configured ? { url, anonKey: key } : { configured: false });
});
app.get('/api/health', (_req, res) => { res.json({ ok: true, configured }); });

// The browser's access token is verified with Supabase on every chat request.
const attempts = new Map<string, { since: number; count: number }>();
app.post('/api/chat', async (req, res) => {
  if (!configured) { res.status(503).json({ error: 'Configura Supabase primero.' }); return; }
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
    const now = Date.now();
    const rate = attempts.get(auth.user.id);
    if (!rate || now - rate.since > 60000) attempts.set(auth.user.id, { since: now, count: 1 });
    else if (++rate.count > 12) { res.status(429).json({ error: 'Espera un minuto antes de continuar.' }); return; }
    if (attempts.size > 10000) for (const [id, entry] of attempts) if (now - entry.since > 60000) attempts.delete(id);
    const [vector] = await embed([question.trim()]);
    const { data: docs, error: searchError } = await db.rpc('match_availability_documents', {
      query_embedding: vector, match_count: 8, p_from: from, p_to: to,
    });
    if (searchError) throw new Error('No se pudo consultar el índice RAG.');
    const { data: stats, error: statsError } = await db.rpc('availability_dashboard', {
      p_from: from, p_to: to, p_bucket: 'day',
    });
    if (statsError) throw new Error('No se pudieron consultar las estadísticas.');
    const result = await answer(question.trim(), { from, to, stats: stats.stats, latest: stats.latest }, docs as Document[]);
    res.json({ answer: result, sources: (docs as Document[]).map(({ id, period_start, content }) => ({ id, period_start, content })) });
  } catch (error) {
    res.status(503).json({ error: error instanceof Error ? error.message : 'No se pudo responder.' });
  }
});

async function start() {
  if (process.argv.includes('--production')) {
    app.use(express.static(resolve('dist')));
    app.get('*', (_req, res) => { res.sendFile(resolve('dist/index.html')); });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  }
  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => console.log('Rappi Makers en http://localhost:' + port));
}
void start();
