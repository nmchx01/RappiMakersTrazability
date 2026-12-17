# Rappi Makers · Trazabilidad

Panel de disponibilidad con React, Tremor, Supabase Realtime y un asistente RAG respaldado por pgvector y OpenAI.

## Inicio local

Requiere Node.js 20.19+ o 22.12+.

```bash
npm install
cp .env.example .env
npm run dev
```

Abre http://localhost:3000. Sin configuración de Supabase se muestra una demostración con datos sintéticos claramente identificados.

## Conectar Supabase

1. En el proyecto Rappi Makers, confirma que existe `public.availability_readings`, creada durante la importación.
2. Ejecuta `supabase/001_dashboard_rag.sql` como propietario desde el SQL Editor. Crea las funciones de consulta, el índice vectorial, las políticas de acceso y la publicación Realtime de la tabla.
3. Crea o invita al usuario en Supabase Auth. Autoriza su UUID desde el SQL Editor:

```sql
insert into app_private.dashboard_members(user_id) values ('UUID_DEL_USUARIO')
on conflict do nothing;
```

Solo los usuarios incluidos en esa tabla pueden leer las mediciones y los documentos. Para revocar acceso, elimina su registro de membresía.

4. Configura `SUPABASE_URL` y `SUPABASE_ANON_KEY` con la URL y la clave publicable/anon del proyecto. Inicia sesión con el usuario autorizado. Nunca uses la clave service role en el navegador.
5. Para el asistente configura `OPENAI_API_KEY` y `SUPABASE_SERVICE_ROLE_KEY` únicamente en el servidor. Ejecuta `npm run index:rag` para generar resúmenes horarios y embeddings de 1536 dimensiones. El proceso envía los resúmenes a OpenAI y puede generar costos.

## Funcionamiento

- El panel consulta agregados en PostgreSQL para evitar el límite de filas de la API. Los filtros relativos se anclan a la última lectura disponible. Las fechas personalizadas se interpretan en hora de Colombia.
- Una suscripción Postgres Changes vuelve a consultar el panel al recibir cambios. Los datos importados corresponden a febrero de 2026. La conexión en vivo muestra nuevas escrituras cuando se produzcan.
- El asistente verifica la sesión y la membresía. Recupera documentos horarios mediante similitud vectorial, consulta estadísticas exactas del intervalo y genera una respuesta con fuentes.
- Ejecuta `npm run index:rag` periódicamente después de nuevas cargas. El proceso conserva embeddings de contenido sin cambios. Los cambios en las lecturas se reflejan en el panel antes de que se actualice el índice RAG.
- Las preguntas y los resúmenes recuperados se envían a OpenAI. Revisa la autorización de tu organización antes de habilitar el servicio.

## Producción

```bash
npm run build
npm start
```

Configura las variables como secretos del servidor de despliegue. Usa HTTPS y un gestor de límites de solicitudes compartido si despliegas varias instancias. El límite incluido es por proceso. Programa la indexación como tarea privada y protege la clave service role. Configura las URL permitidas en Supabase Auth según tu dominio.

## Validación

```bash
npm test
npm run build
```

La tabla importada contenía 67.141 lecturas únicas procedentes de 201 CSV y 69.128 observaciones originales. La columna `source_files` conserva la procedencia. Para probar Realtime inserta una lectura de prueba autorizada y comprueba que cambia el panel. Elimina la prueba mediante el procedimiento habitual de tu proyecto.
