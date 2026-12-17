// Authentication is verified with Supabase Auth before running inference.
const model = new Supabase.ai.Session('gte-small');
Deno.serve(async req => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const token = req.headers.get('Authorization');
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_ANON_KEY');
  if (!token?.startsWith('Bearer ') || !url || !key) return new Response('Unauthorized', { status: 401 });
  const headers = { Authorization: token, apikey: key, 'Content-Type': 'application/json' };
  const user = await fetch(url + '/auth/v1/user', { headers });
  if (!user.ok) return new Response('Unauthorized', { status: 401 });
  const access = await fetch(url + '/rest/v1/rpc/availability_access', { method: 'POST', headers, body: '{}' });
  if (!access.ok || await access.json() !== true) return new Response('Forbidden', { status: 403 });
  try {
    const raw = await req.text();
    if (raw.length > 12000) return new Response('Too large', { status: 413 });
    const { texts } = JSON.parse(raw);
    if (!Array.isArray(texts) || texts.length < 1 || texts.length > 8 ||
      texts.some(t => typeof t !== 'string' || !t.length || t.length > 1500))
      return new Response('Invalid input', { status: 400 });
    const vectors = [];
    for (const text of texts) {
      const vector = await model.run(text, { mean_pool: true, normalize: true });
      vectors.push(Array.from(vector as Float32Array));
    }
    return Response.json({ vectors });
  } catch { return new Response('Embedding failed', { status: 500 }); }
});
