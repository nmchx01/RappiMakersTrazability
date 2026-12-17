import { useEffect, useMemo, useRef, useState } from 'react';
import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js';
import { DotLottieReact, setWasmUrl } from '@lottiefiles/dotlottie-react';
import { ArrowUpRight, BarChart3, CalendarDays, ChevronDown, LogOut, MessageCircle, Send, ShieldCheck, Trash2, X } from 'lucide-react';
import Explorer from './Explorer';
import { rangeFor, type Bounds, type Source } from './types';

const periods = [{ label: 'Todo', hours: 0 }, { label: '1 h', hours: 1 }, { label: '24 h', hours: 24 }, { label: '7 días', hours: 168 }, { label: '30 días', hours: 720 }];
type Config = { url?: string; anonKey?: string };
type Range = { from: string; to: string };
type Message = { role: 'user' | 'assistant'; text: string; sources?: Source[] };
setWasmUrl('/brand/dotlottie-player.wasm');

function Brand() {
  return <div className="brand"><img className="trazability-wordmark" src="/brand/trazability.jpg" alt="Trazability by Rappi" /></div>;
}

function Mascot() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true"><path fill="#ef3152" d="M24 42 6 24C-5 10 13 0 24 13 35 0 53 10 42 24Z" /></svg>
    : <DotLottieReact src="/brand/chat-assistant.lottie" autoplay loop aria-hidden="true" />;
}

function Chat({ open, close, session, range }: { open: boolean; close: () => void; session: Session | null; range: Range | null }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => { if (open) bottom.current?.scrollIntoView({ block: 'nearest' }); }, [messages, busy, open]);
  function clearConversation() {
    pending.current?.abort(); pending.current = null;
    setMessages([]); setQuestion(''); setBusy(false);
  }
  async function send(text: string) {
    const q = text.trim();
    if (!q || busy || !session || !range) return;
    const controller = new AbortController(); pending.current = controller;
    setMessages(m => [...m, { role: 'user', text: q }]); setQuestion(''); setBusy(true);
    try {
      const res = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json',
        Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ question: q, ...range }), signal: controller.signal });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'No se pudo responder.');
      setMessages(m => [...m, { role: 'assistant', text: body.answer, sources: body.sources }]);
    } catch (e) {
      if (!controller.signal.aborted) setMessages(m => [...m, { role: 'assistant', text: e instanceof Error ? e.message : 'Error de conexión.' }]);
    } finally { if (pending.current === controller) { pending.current = null; setBusy(false); } }
  }
  if (!open) return null;
  return <aside className="chat-panel floating-chat" role="dialog" aria-label="Pregúntale a Trazy">
    <div className="chat-head"><img className="trazy-avatar" src="/brand/rappi-logo.jpg" alt="" /><div className="chat-identity"><strong>Pregúntale a Trazy</strong><small>Tu asistente de Trazability</small></div>
      <button className="icon-button clear-chat" onClick={clearConversation} aria-label="Borrar conversación" title="Borrar conversación de esta sesión"><Trash2 size={18} /></button>
      <button className="icon-button" onClick={close} aria-label="Cerrar asistente"><X size={20} /></button></div>
    <div className="chat-body"><div className="chat-intro"><h3>¡Hola! Soy Trazy</h3><p>Pregúntame sobre los datos, o descubre mi historia.</p></div>
      {messages.length === 0 && ['¿Quién es Trazy?', '¿Qué puedes hacer?', '¿Cuál fue el promedio del período?', '¿Cuáles fueron los valores extremos?'].map(q =>
        <button key={q} className="suggestion" onClick={() => void send(q)}>{q}<ArrowUpRight size={15}/></button>)}
      {messages.map((m, i) => <div key={i} className={'message ' + m.role}><span>{m.role === 'user' ? 'Tú' : 'Asistente'}</span><p>{m.text}</p>
        {m.sources && m.sources.length > 0 && <details><summary>Fuentes consultadas ({m.sources.length})</summary>
          {m.sources.map((s, j) => <p key={s.id}>[{j + 1}] {s.content}</p>)}</details>}</div>)}
      {busy && <div className="message assistant">Consultando fuentes…</div>}<div ref={bottom} /></div>
    <form className="chat-form" onSubmit={e => { e.preventDefault(); void send(question); }}>
      <input aria-label="Tu pregunta" value={question} onChange={e => setQuestion(e.target.value)} maxLength={1000} placeholder="Escribe tu pregunta…" disabled={busy} />
      <button disabled={busy || !question.trim() || !range} aria-label="Enviar"><Send size={18}/></button></form>
  </aside>;
}

export default function App() {
  const [db, setDb] = useState<SupabaseClient | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [bounds, setBounds] = useState<Bounds>({ first: null, last: null, count: 0 });
  const [hours, setHours] = useState(0);
  const [custom, setCustom] = useState<Range | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const [startDate, setStartDate] = useState(''); const [endDate, setEndDate] = useState('');
  const [chatOpen, setChatOpen] = useState(false);
  const [live, setLive] = useState('offline'); const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState(''); const [signing, setSigning] = useState(false);
  const range = useMemo(() => custom || (bounds.last && bounds.first ? (hours === 0
    ? { from: bounds.first, to: new Date(Date.parse(bounds.last) + 1000).toISOString() }
    : rangeFor(bounds.last, hours)) : null), [custom, bounds.first, bounds.last, hours]);

  useEffect(() => {
    let active = true;
    fetch('/api/config').then(r => r.json()).then((c: Config) => {
      if (active && c.url && c.anonKey) setDb(createClient(c.url, c.anonKey));
    }).catch(() => {}).finally(() => { if (active) setLoaded(true); });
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
      setAllowed(false); setBounds({ first: null, last: null, count: 0 }); setCustom(null); setChatOpen(false); return;
    }
    let active = true;
    void db.rpc('availability_access').then(({ data, error }) => {
      if (!active) return;
      setAllowed(Boolean(data) && !error);
      setLoginError(error ? 'No se pudieron comprobar los permisos.' : !data ? 'Esta cuenta no tiene acceso.' : '');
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
      if (error) setError('No se pudo cargar el rango de datos.');
      else { setBounds(data as Bounds); setError(''); }
    });
    return () => { active = false; };
  }, [db, allowed, revision]);
  useEffect(() => {
    if (!chatOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setChatOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chatOpen]);

  async function login(e: React.FormEvent) {
    e.preventDefault(); if (!db) return;
    setSigning(true); setLoginError('');
    try {
      const { error } = await db.auth.signInWithPassword({ email: email.trim(), password });
      if (error) setLoginError('No se pudo iniciar sesión. Revisa tus credenciales.');
      else setPassword('');
    } catch { setLoginError('No se pudo conectar. Intenta de nuevo.'); }
    finally { setSigning(false); }
  }
  function applyDates(e: React.FormEvent) {
    e.preventDefault();
    const from = new Date(startDate + 'T00:00:00Z');
    const end = new Date(endDate + 'T00:00:00Z'); end.setTime(end.getTime() + 86400000);
    if (!Number.isFinite(+from) || !Number.isFinite(+end) || +end <= +from || +end - +from > 3650 * 86400000) {
      setError('Selecciona un intervalo válido de hasta 10 años.'); return;
    }
    setCustom({ from: from.toISOString(), to: end.toISOString() }); setDateOpen(false); setError('');
  }
  if (!loaded) return <div className="access-screen"><p>Conectando con Trazability…</p></div>;
  if (!db) return <div className="access-screen"><div className="access-dialog"><Brand /><h1>Conexión no disponible</h1>
    <p>Recarga la página para intentarlo de nuevo.</p><button className="ask-button" onClick={() => window.location.reload()}>Reintentar</button></div></div>;
  if (!allowed) return <div className="access-screen"><section className="access-dialog" role="dialog" aria-modal="true" aria-labelledby="access-title">
    <Brand /><h1 id="access-title" className="sr-only">Iniciar sesión</h1>
    {session ? <><p className="error">{loginError || 'Comprobando permisos…'}</p>
      <button className="ask-button" onClick={() => void db.auth.signOut()}>Cerrar sesión</button></> :
      <form onSubmit={login}><label>Correo electrónico<input type="email" autoComplete="username" required
        placeholder="tu correo" value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label>Contraseña<input type="password" autoComplete="current-password" required
          placeholder="Tu contraseña" value={password} onChange={e => setPassword(e.target.value)} /></label>
        {loginError && <p className="error" role="alert">{loginError}</p>}
        <button className="ask-button" disabled={signing}>{signing ? 'Ingresando…' : 'Iniciar sesión'} <ArrowUpRight size={17} /></button>
      </form>}
    <div className="access-foot"><ShieldCheck size={15}/> Acceso protegido</div>
  </section></div>;

  return <div className="app-shell">
    <aside className="sidebar"><Brand /><div className="side-label">ESPACIO DE TRABAJO</div>
      <nav><button className="nav-item active" onClick={() => setChatOpen(false)} aria-label="Panel general"><BarChart3 size={19} />Panel general</button>
        <button className="nav-item" aria-expanded={chatOpen} onClick={() => setChatOpen(v => !v)} aria-label="Trazy"><MessageCircle size={19} />Trazy</button></nav>
      <button className="assistant-float" onClick={() => setChatOpen(v => !v)} aria-expanded={chatOpen}
        aria-label={chatOpen ? 'Cerrar chat con Trazy' : 'Pregúntale a Trazy'}>
        <span className="trazy-callout">{chatOpen ? 'Cerrar chat' : 'Pregúntale a Trazy'}</span>
        <span className="assistant-animation" aria-hidden="true"><Mascot /></span></button></aside>
    <main className="main"><header className="topbar"><div className="breadcrumb"><span>Trazability</span><span>/</span><strong>Disponibilidad</strong></div>
      <div className="top-actions"><span className={'status ' + (live === 'connected' ? 'online' : '')}><i />
        {live === 'connected' ? 'En vivo' : live === 'error' ? 'Sin conexión' : 'Conectando'}</span>
        <button className="icon-button" onClick={() => void db.auth.signOut()} aria-label="Cerrar sesión"><LogOut size={18} /></button></div></header>
      <div className="content"><div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line" />TRAZABILITY</div>
        <h1>Disponibilidad de tiendas</h1><p>Consulta las tendencias y lecturas de disponibilidad.</p></div>
      </div>
        {error && <div className="notice error">{error}</div>}
        <div className="section-bar"><div><div className="section-kicker">PERÍODO</div><h2>Explorar datos</h2></div>
          <div className="filter-wrap"><div className="periods">{periods.map(p => <button key={p.hours} className={!custom && hours === p.hours ? 'selected' : ''}
            onClick={() => { setHours(p.hours); setCustom(null); setDateOpen(false); }}>{p.label}</button>)}</div>
            <button className={'date-button ' + (custom ? 'selected' : '')} onClick={() => setDateOpen(v => !v)}><CalendarDays size={16} />Fechas<ChevronDown size={14} /></button>
            {dateOpen && <form className="date-popover" onSubmit={applyDates}><strong>Intervalo personalizado</strong>
              <label>Desde (UTC)<input type="date" required value={startDate} onChange={e => setStartDate(e.target.value)} /></label>
              <label>Hasta (UTC)<input type="date" required value={endDate} onChange={e => setEndDate(e.target.value)} /></label>
              <button className="ask-button">Aplicar</button></form>}</div></div>
        <Explorer db={db} allowed={allowed} range={range} revision={revision} />
      </div></main>
    <Chat key={session?.user.id || 'guest'} open={chatOpen} close={() => setChatOpen(false)} session={session} range={range} />
  </div>;
}
