# Rappi Makers · Trazabilidad

Panel privado de disponibilidad con React, Tremor, Supabase Realtime y Vercel.

## Desarrollo

```bash
npm install
cp .env.example .env
npm run dev
npm test
npm run build
```

Configura `SUPABASE_URL` y `SUPABASE_ANON_KEY` con la URL y clave publicable del proyecto. Aplica las migraciones de `supabase/migrations` con Supabase CLI. Autoriza los correos desde una sesión administrativa en `app_private.dashboard_allowed_emails`. Supabase exige un correo confirmado para acceder a los datos mediante RLS.

## Asistente RAG

1. El servidor valida la sesión y la autorización de Supabase.
2. PostgreSQL prepara resúmenes horarios desde las lecturas del intervalo. Los cambios invalidan los vectores anteriores.
3. Una función autenticada de Supabase genera embeddings de 384 dimensiones con gte-small y los guarda en pgvector. La indexación inicial puede tardar y continuar en la siguiente consulta.
4. Groq traduce la pregunta al inglés para gte-small. Los resúmenes se convierten al inglés mediante sustitución de etiquetas. PostgreSQL recupera fuentes por similitud y el servidor añade estadísticas exactas del período.
5. Groq genera afirmaciones con citas literales. Se validan las citas y cifras, se realiza una segunda comprobación y se muestran extractos literales si esa comprobación falla.

El sistema limita el tamaño de las solicitudes, aplica límites de frecuencia persistentes y rechaza patrones conocidos de inyección. El modelo no dispone de herramientas ni credenciales de base de datos. Estas medidas reducen el riesgo y no garantizan ausencia de alucinaciones o ataques. Las fuentes pueden incluir toda la hora en los extremos del intervalo. El resumen del período usa los límites exactos.

## Vercel y Groq

Configura `GROQ_API_KEY` como secreto de servidor en Vercel. El modelo predeterminado es `openai/gpt-oss-120b` servido por Groq. Puedes cambiarlo con `GROQ_CHAT_MODEL`. Las preguntas y fuentes recuperadas se envían a Groq y pueden generar cargos. Los embeddings se calculan en Supabase. gte-small está orientado al inglés, por lo que la traducción puede afectar la recuperación.

Despliega la función con `npx supabase functions deploy availability-embed --no-verify-jwt --use-api`. La función valida la sesión con Supabase Auth y la lista de acceso antes de ejecutar inferencia. Despliega la web con `vercel deploy --prod`. Configura la URL de producción en las URL permitidas de Supabase Auth. Los datos históricos se visualizan en UTC. Realtime actualiza el panel cuando cambian las lecturas.
