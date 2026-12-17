import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import { embed } from '../server/rag';

const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Configura SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en el servidor.');
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { error: refreshError } = await db.rpc('refresh_availability_documents');
if (refreshError) throw refreshError;
let indexed = 0;
// Always fetch the first unindexed batch. Indexed rows leave the result set.
while (true) {
  const { data, error } = await db.from('availability_documents')
    .select('id,content').is('embedding', null).order('id').limit(64);
  if (error) throw error;
  if (!data?.length) break;
  const vectors = await embed(data.map(d => d.content));
  for (let i = 0; i < data.length; i++) {
    const { error: updateError } = await db.from('availability_documents')
      .update({ embedding: vectors[i] }).eq('id', data[i].id).eq('content', data[i].content);
    if (updateError) throw updateError;
    indexed++;
  }
  console.log('Documentos procesados:', indexed);
}
