# Trazability by Rappi

Panel privado para explorar lecturas de disponibilidad de tiendas. Reúne indicadores, gráficos, registros y un asistente llamado **Trazy** que responde consultas con fuentes recuperadas de los datos.

## Acceso

- [Aplicación en Vercel](https://rappi-makers-trazability.vercel.app)
- El acceso requiere una cuenta de Supabase Auth autorizada. Las credenciales se administran fuera del repositorio.
- El panel recibe cambios mediante Supabase Realtime. Los filtros temporales se aplican también al chat.

## Qué incluye

- **Resumen general** con promedio, pico, lecturas en cero y otros indicadores.
- **Detalle** con visualizaciones temporales y distribución de las lecturas.
- **Registros** con búsqueda, filtros y paginación.
- **Trazy** como acceso flotante, preguntas sugeridas, respuestas con fuentes y borrado de la conversación de la sesión.

## Arquitectura

| Componente | Función |
| --- | --- |
| React, TypeScript y Vite | Interfaz y compilación |
| Tremor y Recharts | Gráficos interactivos y ejes |
| CSS y Lucide | Estilo visual e iconos |
| Supabase Auth y PostgreSQL | Autenticación, datos, permisos y agregaciones |
| Supabase Realtime | Notificación de cambios en las lecturas |
| pgvector y gte-small | Índice vectorial y embeddings de 384 dimensiones |
| Express y Groq | API de consulta y generación de respuestas |
| Vercel | Hosting de la web y funciones de API |

El navegador consulta Supabase con la sesión del usuario. Las políticas RLS restringen la lectura a miembros autorizados. La API valida la sesión y consulta estadísticas exactas del intervalo. Las preguntas habituales sobre el promedio y los extremos se responden directamente con esos cálculos. Para consultas específicas, la API prepara documentos horarios, genera embeddings en Supabase y recupera documentos similares con pgvector. Las preguntas abiertas reciben también evidencia cronológica representativa. Groq genera respuestas con citas que se verifican por afirmación. Si la verificación falla, Trazy puede ofrecer un resumen contextual del intervalo y señalar los límites de la respuesta. Los saludos y preguntas de identidad usan respuestas locales.

## Seguridad y límites

- La clave de Groq permanece en el servidor. Nunca se incluye en el cliente ni en Git.
- La autorización se verifica en Supabase y en la API. El acceso a datos depende de RLS.
- La API limita frecuencia, tamaño de preguntas e intervalos, y filtra patrones conocidos de inyección.
- Las respuestas pueden contener errores. Las comprobaciones y fuentes reducen el riesgo, sin garantizar inmunidad a ataques.
- Las consultas a Groq pueden generar costos y envían preguntas y fuentes recuperadas al proveedor. Los embeddings se generan en Supabase.
- Las fuentes horarias pueden cubrir la hora completa en los extremos del intervalo. Las estadísticas del resumen usan los límites exactos. Los intervalos se procesan en UTC.

## Estructura

```text
src/                         Interfaz, panel y chat
server/                      API, recuperación y respuestas de Trazy
api/                         Entrada de funciones Vercel
supabase/migrations/         Esquema, permisos y funciones SQL
supabase/functions/          Función de embeddings
public/brand/                Recursos visuales y animación
tests/                       Pruebas de seguridad, rangos y Trazy
```

## Desarrollo local

Se necesita Node.js con npm y un proyecto Supabase con los datos importados. La tabla `public.availability_readings` debe existir con las columnas utilizadas por las migraciones, entre ellas `observed_at` y `value`.

```bash
npm ci
cp .env.example .env
npm run dev
```

Completa las variables en el archivo local. En PowerShell puedes usar `Copy-Item .env.example .env`. Abre la dirección que indique el servidor.

| Variable | Uso |
| --- | --- |
| `SUPABASE_URL` | URL del proyecto |
| `SUPABASE_ANON_KEY` | Clave pública o publicable de Supabase |
| `GROQ_API_KEY` | Secreto de Groq, solo servidor |
| `GROQ_CHAT_MODEL` | Modelo de Groq, opcional |
| `PORT` | Puerto local, opcional |

## Configuración de Supabase

1. Vincula el proyecto con Supabase CLI y aplica las migraciones de `supabase/migrations` en orden. Revisa el esquema y realiza una copia de seguridad antes de aplicar cambios en producción.
2. Configura la cuenta en Supabase Auth y autorízala mediante la lista de acceso que crean las migraciones. Mantén la administración de esa lista fuera del navegador.
3. Despliega la función de embeddings con `npx supabase functions deploy availability-embed --no-verify-jwt --use-api`. La función valida la sesión y el permiso de acceso antes de generar vectores.
4. Comprueba que Realtime publique la tabla de lecturas y configura las URL permitidas de Auth para tu dominio.

## Pruebas y despliegue

```bash
npm test
npm run build
```

En Vercel vincula el proyecto, configura las variables de entorno y ejecuta `vercel deploy --prod`. El proyecto usa Vite para la web y una función de API con duración máxima configurada de 120 segundos. La primera consulta de un intervalo puede tardar mientras se indexan sus documentos.

No publiques archivos `.env`, claves, tokens ni datos privados. Las variables de ejemplo contienen únicamente marcadores.

## Recursos

- [Tremor](https://www.tremor.so/) · [Supabase](https://supabase.com/) · [Groq](https://groq.com/) · [Vercel](https://vercel.com/)
