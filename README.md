# Rappi Makers · Trazabilidad

Panel de disponibilidad con React, Tremor, Supabase Realtime y Vercel.

## Funcionalidades

- Resumen ejecutivo con seis indicadores calculados sobre el intervalo seleccionado.
- Detalle con gráficos horarios y diarios, mapa de calor y tabla de resumen.
- Registros paginados con búsqueda, filtros de estado y descarga CSV.
- Asistente analítico con recuperación de evidencia horaria y estadísticas verificables.
- Acceso mediante Supabase Auth y lista privada de correos confirmados.

Los datos originales son históricos. Realtime actualiza el panel cuando se insertan o modifican lecturas. Los filtros relativos se anclan a la última lectura. Las gráficas y registros usan UTC.

## Desarrollo

```bash
npm install
cp .env.example .env
npm run dev
npm test
npm run build
```

Configura `SUPABASE_URL` y `SUPABASE_ANON_KEY` con la URL y clave publicable de Supabase. Nunca expongas claves secretas al navegador.

## Supabase

Las migraciones de `supabase/migrations` crean las funciones de consulta, la lista privada de acceso y la publicación Realtime para la tabla existente `availability_readings`.

```bash
npx supabase login
npx supabase link --project-ref TU_PROJECT_REF
npx supabase db push --remote --dry-run
npx supabase db push --remote
```

Para autorizar un correo, insértalo en `app_private.dashboard_allowed_emails` desde una sesión administrativa. Solo se aceptan usuarios con correo confirmado. La lista se administra directamente en la base y no se publica en el repositorio.

## Asistente

Sin clave de OpenAI, el asistente recupera resúmenes horarios actuales mediante PostgreSQL y responde consultas estadísticas con plantillas y fuentes. Con `OPENAI_API_KEY` y un índice vectorial, habilita respuestas generativas y búsqueda semántica con pgvector. Para construir ese índice se requieren `SUPABASE_SERVICE_ROLE_KEY` y `OPENAI_API_KEY` en un entorno privado, y ejecutar `npm run index:rag`. El indexador envía resúmenes a OpenAI y puede generar costos. Actualiza el índice periódicamente. Mantén la clave service role fuera del navegador y del repositorio.

## Vercel

El proyecto usa Vite para la interfaz y una función Node en `api/[...path].ts` para el asistente. Configura las variables de Supabase en los entornos de Vercel y despliega con `vercel deploy --prod`. Para activar la modalidad generativa, agrega la clave de OpenAI como secreto del servidor y prepara el índice privado.

Configura la URL de producción de Vercel en las URL de redirección permitidas de Supabase Auth para confirmar cuentas nuevas.
