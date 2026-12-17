import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js';
import { Card } from '@tremor/react';
import { DotLottieReact, setWasmUrl } from '@lottiefiles/dotlottie-react';
import Explorer from './Explorer';
import { Activity, ArrowDownRight, ArrowUpRight, BarChart3, CalendarDays, Check, ChevronDown,
  CircleHelp, Clock3, Database, Layers3, LogOut, MessageCircle, Radio, Send, ShieldCheck,
  SlidersHorizontal, Sparkles, TrendingUp, X, Zap } from 'lucide-react';
import { bucketFor, clockTime, date, number, rangeFor, shortDate, type Bounds, type Dashboard, type Source } from './types';
import { demoBounds, demoDashboard } from './demo';

const periods = [{ label: 'Todo', hours: 0 }, { label: '1 h', hours: 1 }, { label: '24 h', hours: 24 }, { label: '7 días', hours: 168 }, { label: '30 días', hours: 720 }];
type Config = { url?: string; anonKey?: string; configured?: boolean };
type Message = { role: 'user' | 'assistant'; text: string; sources?: Source[] };
type Range = { from: string; to: string };
setWasmUrl('/brand/dotlottie-player.wasm');

function AssistantAnimation() {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return reducedMotion ? <Sparkles size={25} /> :
    <DotLottieReact src="/brand/chat-assistant.lottie" autoplay loop aria-hidden="true" />;
}

function Brand() {
  return <div className="brand"><img className="brand-logo" src="/brand/rappi-logo.jpg" alt="" />
    <img className="brand-wordmark" src="/brand/rappi-wordmark.jpg" alt="Rappi" /></div>;
}

function Stat({ title, value, caption, icon, tone }: { title: string; value: string; caption: string; icon: React.ReactNode; tone: string }) {
  return <Card className="stat-card"><div className="stat-top"><span>{title}</span><div className={'stat-icon ' + tone}>{icon}</div></div>
    <div className="stat-value">{value}</div><div className="stat-caption">{caption}</div></Card>;
}

function Chat({ open, close, session, range, demo }: { open: boolean; close: () => void; session: Session | null; range: Range | null; demo: boolean }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'nearest' }); }, [messages, busy]);
  async function send(text: string) {
    const q = text.trim();
    if (!q || busy || demo || !session || !range) return;
    setMessages(m => [...m, { role: 'user', text: q }]); setQuestion(''); setBusy(true);
    try {
      const res = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json',
        Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ question: q, ...range }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'No se pudo responder.');
      setMessages(m => [...m, { role: 'assistant', text: body.answer, sources: body.sources }]);
    } catch (e) { setMessages(m => [...m, { role: 'assistant', text: e instanceof Error ? e.message : 'Error de conexión.' }]); }
    finally { setBusy(false); }
  }
  if (!open) return null;
  return <div className="chat-backdrop" onClick={close}><aside className="chat-panel" onClick={e => e.stopPropagation()}>
    <div className="chat-head"><div className="assistant-icon"><Sparkles size={21} /></div><div><strong>Asistente IA</strong><small>Consultas sobre disponibilidad</small></div>
      <button className="icon-button" onClick={close} aria-label="Cerrar asistente"><X size={20} /></button></div>
    <div className="chat-body"><div className="chat-intro"><Sparkles size={22} /><h3>Explora tus datos</h3>
      <p>Pregunta sobre el período seleccionado en el panel.</p></div>
      {demo && <div className="notice">Conecta Supabase y configura el servicio de IA para activar el asistente.</div>}
      {messages.length === 0 && ['¿Cuál fue el promedio del período?', '¿Cuáles fueron los valores extremos?'].map(q =>
        <button key={q} className="suggestion" disabled={demo} onClick={() => void send(q)}>{q}<ArrowUpRight size={15} /></button>)}
      {messages.map((m, i) => <div key={i} className={'message ' + m.role}><span>{m.role === 'user' ? 'Tú' : 'Asistente'}</span><p>{m.text}</p>
        {m.sources && m.sources.length > 0 && <details><summary>Fuentes consultadas ({m.sources.length})</summary>
          {m.sources.map((s, j) => <p key={s.id}>[{j + 1}] {s.content}</p>)}</details>}</div>)}
      {busy && <div className="message assistant">Consultando fuentes…</div>}<div ref={bottom} /></div>
    <form className="chat-form" onSubmit={e => { e.preventDefault(); void send(question); }}>
      <input value={question} onChange={e => setQuestion(e.target.value)} maxLength={1000} placeholder="Escribe tu pregunta…" disabled={demo || busy} />
      <button disabled={demo || busy || !question.trim()} aria-label="Enviar"><Send size={18} /></button></form>
  </aside></div>;
}

export default function App() {
  const [db, setDb] = useState<SupabaseClient | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [bounds, setBounds] = useState<Bounds>(demoBounds);
  const [data, setData] = useState<Dashboard | null>(null);
  const [hours, setHours] = useState(0);
  const [custom, setCustom] = useState<Range | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const [startDate, setStartDate] = useState(''); const [endDate, setEndDate] = useState('');
  const [chatOpen, setChatOpen] = useState(false); const [settings, setSettings] = useState(false);
  const [live, setLive] = useState('offline'); const [revision, setRevision] = useState(0);
  const [error, setError] = useState(''); const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState(''); const [signing, setSigning] = useState(false);
  const demo = loaded && !db;
  const range = useMemo(() => custom || (bounds.last && bounds.first ? (hours === 0 ? { from: bounds.first, to: new Date(Date.parse(bounds.last) + 1000).toISOString() } : rangeFor(bounds.last, hours)) : null), [custom, bounds.first, bounds.last, hours]);
  const span = range ? (Date.parse(range.to) - Date.parse(range.from)) / 3600000 : hours;
  const bucket = bucketFor(span);

  useEffect(() => {
    let active = true;
    fetch('/api/config').then(r => r.json()).then((c: Config) => {
      if (active && c.url && c.anonKey) {
        setBounds({ first: null, last: null, count: 0 });
        setDb(createClient(c.url, c.anonKey));
      }
    }).catch(() => { if (active) setError('No se pudo conectar al servidor.'); }).finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!db) return;
    let active = true;
    void db.auth.getSession().then(({ data }) => { if (active) setSession(data.session); });
    const { data: sub } = db.auth.onAuthStateChange((_event, s) => { if (active) setSession(s); });
    return () => { active = false; sub.subscription.unsubscribe(); };
  }, [db]);
  useEffect(() => {
    if (!db || !session) {
      setAllowed(false);
      if (db) { setData(null); setBounds({ first: null, last: null, count: 0 }); setCustom(null); }
      return;
    }
    let active = true;
    void db.rpc('availability_access').then(({ data, error }) => {
      if (!active) return;
      setAllowed(Boolean(data) && !error);
      if (error) setLoginError('Falta aplicar la migración SQL del panel.');
      else if (!data) setLoginError('Tu usuario aún no tiene acceso al panel.');
      else setLoginError('');
    });
    return () => { active = false; };
  }, [db, session]);
  useEffect(() => {
    if (!db || !allowed) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = db.channel('availability-live').on('postgres_changes',
      { event: '*', schema: 'public', table: 'availability_readings' }, () => {
        clearTimeout(timer); timer = setTimeout(() => setRevision(n => n + 1), 700);
      }).subscribe(status => setLive(status === 'SUBSCRIBED' ? 'connected' : status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' ? 'error' : 'connecting'));
    return () => { clearTimeout(timer); void db.removeChannel(channel); setLive('offline'); };
  }, [db, allowed]);
  useEffect(() => {
    if (!db || !allowed) return;
    let active = true;
    void db.rpc('availability_bounds').then(({ data, error }) => {
      if (!active) return;
      if (error) setError('No se pudo consultar el rango de datos.');
      else { setBounds(data as Bounds); setError(''); }
    });
    return () => { active = false; };
  }, [db, allowed, revision]);
  useEffect(() => { if (demo) setData(demoDashboard(hours || 264)); }, [demo, hours]);

  async function login(e: React.FormEvent) {
    e.preventDefault(); if (!db) return;
    setSigning(true); setLoginError('');
    const { error } = await db.auth.signInWithPassword({ email: email.trim(), password });
    if (error) setLoginError(error.code === 'email_not_confirmed'
      ? 'Confirma tu correo desde el enlace enviado por Supabase y vuelve a ingresar.'
      : 'No se pudo iniciar sesión. Revisa tus credenciales.');
    else setPassword('');
    setSigning(false);
  }
  function choosePeriod(h: number) { setHours(h); setCustom(null); setDateOpen(false); }
  function applyDates(e: React.FormEvent) {
    e.preventDefault();
    const from = new Date(startDate + 'T00:00:00Z');
    const end = new Date(endDate + 'T00:00:00Z'); end.setTime(end.getTime() + 86400000);
    if (!Number.isFinite(+from) || !Number.isFinite(+end) || +end <= +from || +end - +from > 3650 * 86400000) {
      setError('Selecciona un intervalo válido de hasta 10 años.'); return;
    }
    setCustom({ from: from.toISOString(), to: end.toISOString() }); setDateOpen(false); setError('');
  }
  const chart = useMemo(() => (data?.series || []).map(b => ({
    label: span <= 24 ? clockTime(b.time) : shortDate(b.time) + (bucket === 'hour' ? ' ' + clockTime(b.time) : ''),
    Promedio: Math.round(b.average),
  })), [data, span, bucket]);
  const status = demo ? 'Demostración' : live === 'connected' ? 'En vivo' : live === 'error' ? 'Sin conexión' : 'Conectando';
  const stats = data?.stats;
  const titleRange = range ? shortDate(range.from) + ' – ' + shortDate(range.to) : 'Sin intervalo';
  if (!loaded) return <div className="access-screen"><p>Conectando con Rappi Makers…</p></div>;
  if (!db) return <div className="access-screen"><div className="access-dialog"><Brand />
    <h1>Conexión no disponible</h1><p>No se pudo conectar al servicio de acceso. Recarga la página para intentarlo de nuevo.</p>
    <button className="ask-button" onClick={() => window.location.reload()}>Reintentar</button></div></div>;
  if (!allowed) return <div className="access-screen"><section className="access-dialog" role="dialog" aria-modal="true" aria-labelledby="access-title">
    <Brand /><div className="access-lock"><ShieldCheck size={23} /></div>
    <div className="eyebrow">RAPPI MAKERS · ACCESO PRIVADO</div><h1 id="access-title">Ingresar al panel</h1>
    <p>Inicia sesión para consultar los datos de disponibilidad.</p>
    {session ? <><p className="error">{loginError || 'Comprobando permisos…'}</p>
      <button className="ask-button" onClick={() => void db.auth.signOut()}>Cerrar sesión</button></> :
      <form onSubmit={login}><label>Correo electrónico<input type="email" autoComplete="username" required
        placeholder="tu correo" value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label>Contraseña<input type="password" autoComplete="current-password" required
          placeholder="Tu contraseña" value={password} onChange={e => setPassword(e.target.value)} /></label>
        {loginError && <p className="error" role="alert">{loginError}</p>}
        <button className="ask-button" disabled={signing}>{signing ? 'Ingresando…' : 'Iniciar sesión'} <ArrowUpRight size={17} /></button>
      </form>}
    <div className="access-foot"><ShieldCheck size={15} /> Acceso protegido por Supabase</div>
  </section></div>;
  return <div className="app-shell">
    <aside className="sidebar"><Brand /><div className="side-label">ESPACIO DE TRABAJO</div>
      <nav><button className="nav-item active" onClick={() => { setChatOpen(false); setSettings(false); }}><BarChart3 size={19} />Panel general</button>
        <button className="nav-item" onClick={() => setChatOpen(true)}><MessageCircle size={19} />Asistente IA</button>
        <button className="nav-item" onClick={() => setSettings(true)}><Database size={19} />Conexión de datos</button></nav>
      <div className="side-bottom"><div className="side-source"><div className="source-icon"><Database size={17} /></div><div><strong>Supabase</strong><span>Fuente de datos</span></div></div>
        <div className="side-foot"><ShieldCheck size={15} /> Acceso protegido</div></div></aside>
    <main className="main"><header className="topbar"><div className="breadcrumb"><span>Workspace</span><span>/</span><strong>Disponibilidad</strong></div>
      <div className="top-actions"><span className={'status ' + (demo ? 'demo' : live === 'connected' ? 'online' : '')}><i />{status}</span>
        <button className="icon-button help" onClick={() => setSettings(true)} aria-label="Información de conexión"><CircleHelp size={20} /></button>
        {session && <button className="icon-button" onClick={() => void db?.auth.signOut()} aria-label="Cerrar sesión"><LogOut size={18} /></button>}</div></header>
      <div className="content">
        <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line" />RAPPI MAKERS · MONITOREO</div>
          <h1>Disponibilidad de tiendas</h1><p>Explora el monitoreo sintético, sus tendencias y las lecturas de origen.</p></div>
          <button className="ask-button" onClick={() => setChatOpen(true)}><Sparkles size={17} />Consultar IA</button></div>
        {demo && <div className="demo-banner"><SlidersHorizontal size={16} /><span>Vista de demostración. Configura Supabase para ver datos reales.</span>
          <button onClick={() => setSettings(true)}>Ver conexión <ArrowUpRight size={14} /></button></div>}
        {error && <div className="notice error">{error}</div>}
        <div className="section-bar"><div><div className="section-kicker">RESUMEN</div><h2>Explorar datos</h2></div>
          <div className="filter-wrap"><div className="periods">{periods.map(p => <button key={p.hours} className={!custom && hours === p.hours ? 'selected' : ''}
            onClick={() => choosePeriod(p.hours)}>{p.label}</button>)}</div>
            <button className={'date-button ' + (custom ? 'selected' : '')} onClick={() => setDateOpen(v => !v)}><CalendarDays size={16} />Fechas<ChevronDown size={14} /></button>
            {dateOpen && <form className="date-popover" onSubmit={applyDates}><strong>Intervalo personalizado</strong>
              <label>Desde (UTC)<input type="date" required value={startDate} onChange={e => setStartDate(e.target.value)} /></label>
              <label>Hasta (UTC)<input type="date" required value={endDate} onChange={e => setEndDate(e.target.value)} /></label>
              <button className="ask-button">Aplicar</button></form>}</div></div>
        <Explorer db={db} allowed={allowed} demo={demo} data={data} range={range} revision={revision} />
        <footer>Rappi Makers · Trazabilidad <span><Check size={14}/> {demo ? 'Demostración' : 'Supabase'}</span></footer>
      </div></main>
    <Chat key={session?.user.id || 'guest'} open={chatOpen} close={() => setChatOpen(false)} session={session} range={range} demo={demo || !allowed} />
    <button className="assistant-float" onClick={() => setChatOpen(true)} aria-label="Abrir asistente de datos">
      <span className="assistant-animation" aria-hidden="true"><AssistantAnimation /></span><span>Asistente</span></button>
    {settings && <div className="chat-backdrop centered" onClick={() => setSettings(false)}><div className="settings-card" onClick={e => e.stopPropagation()}>
      <button className="icon-button close" onClick={() => setSettings(false)} aria-label="Cerrar"><X size={20} /></button>
      <div className="assistant-icon"><Database size={21} /></div><h2>Conexión de datos</h2>
      <p>{demo ? 'El panel está en modo demostración.' : 'El servidor tiene configurada la conexión de Supabase.'}</p>
      <ol><li>Configura las variables de Supabase en el servidor.</li><li>Aplica la migración SQL y autoriza los usuarios.</li>
        <li>Configura OpenAI y ejecuta el índice RAG.</li></ol><p>Consulta las instrucciones del README del repositorio.</p></div></div>}
  </div>;
}
