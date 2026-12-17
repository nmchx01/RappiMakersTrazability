import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js';
import { AreaChart, Card } from '@tremor/react';
import { Activity, ArrowDownRight, ArrowUpRight, BarChart3, CalendarDays, Check, ChevronDown,
  CircleHelp, Clock3, Database, Layers3, LogOut, MessageCircle, Radio, Send, ShieldCheck,
  SlidersHorizontal, Sparkles, TrendingUp, X, Zap } from 'lucide-react';
import { bucketFor, clockTime, date, number, rangeFor, shortDate, type Bounds, type Dashboard, type Source } from './types';
import { demoBounds, demoDashboard } from './demo';

const periods = [{ label: '1 h', hours: 1 }, { label: '24 h', hours: 24 }, { label: '7 días', hours: 168 }, { label: '30 días', hours: 720 }];
type Config = { url?: string; anonKey?: string; configured?: boolean };
type Message = { role: 'user' | 'assistant'; text: string; sources?: Source[] };
type Range = { from: string; to: string };

function Brand() {
  return <div className="brand"><div className="brand-mark"><Layers3 size={24} strokeWidth={2.4} /></div>
    <div><strong>Rappi Makers</strong><span>Observability</span></div></div>;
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
  const [hours, setHours] = useState(24);
  const [custom, setCustom] = useState<Range | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const [startDate, setStartDate] = useState(''); const [endDate, setEndDate] = useState('');
  const [chatOpen, setChatOpen] = useState(false); const [settings, setSettings] = useState(false);
  const [live, setLive] = useState('offline'); const [revision, setRevision] = useState(0);
  const [error, setError] = useState(''); const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState(''); const [signing, setSigning] = useState(false);
  const demo = loaded && !db;
  const range = useMemo(() => custom || (bounds.last ? rangeFor(bounds.last, hours) : null), [custom, bounds.last, hours]);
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
  useEffect(() => {
    if (demo) { setData(demoDashboard(hours)); return; }
    if (!db || !allowed || !range) return;
    let active = true; setLoading(true);
    void db.rpc('availability_dashboard', { p_from: range.from, p_to: range.to, p_bucket: bucket })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) { setError('No se pudieron cargar las mediciones.'); setData(null); }
        else { setData(data as Dashboard); setError(''); }
        setLoading(false);
      });
    return () => { active = false; };
  }, [demo, db, allowed, range, bucket, revision, hours]);

  async function login(e: React.FormEvent) {
    e.preventDefault(); if (!db) return;
    setSigning(true); setLoginError('');
    const { error } = await db.auth.signInWithPassword({ email, password });
    if (error) setLoginError('No se pudo iniciar sesión. Revisa tus credenciales.');
    setSigning(false);
  }
  function choosePeriod(h: number) { setHours(h); setCustom(null); setDateOpen(false); }
  function applyDates(e: React.FormEvent) {
    e.preventDefault();
    const from = new Date(startDate + 'T00:00:00-05:00');
    const end = new Date(endDate + 'T00:00:00-05:00'); end.setTime(end.getTime() + 86400000);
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
        <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line" />MONITOREO DE OPERACIONES</div>
          <h1>Disponibilidad de tiendas</h1><p>Monitorea la evolución de la métrica de disponibilidad y explora su historial.</p></div>
          <button className="ask-button" onClick={() => setChatOpen(true)}><Sparkles size={17} />Consultar IA</button></div>
        {demo && <div className="demo-banner"><SlidersHorizontal size={16} /><span>Vista de demostración. Configura Supabase para ver datos reales.</span>
          <button onClick={() => setSettings(true)}>Ver conexión <ArrowUpRight size={14} /></button></div>}
        {loaded && db && !allowed && <div className="login-card"><h2>Acceso al panel</h2>
          {session ? <><p>{loginError || 'Comprobando permisos…'}</p><button className="ask-button" onClick={() => void db.auth.signOut()}>Cerrar sesión</button></> :
          <form onSubmit={login}><input type="email" required placeholder="Correo electrónico" value={email} onChange={e => setEmail(e.target.value)} />
            <input type="password" required placeholder="Contraseña" value={password} onChange={e => setPassword(e.target.value)} />
            <button className="ask-button" disabled={signing}>Iniciar sesión</button></form>}
          {!session && loginError && <p className="error">{loginError}</p>}</div>}
        {error && <div className="notice error">{error}</div>}
        <div className="section-bar"><div><div className="section-kicker">RESUMEN</div><h2>Vista general</h2></div>
          <div className="filter-wrap"><div className="periods">{periods.map(p => <button key={p.hours} className={!custom && hours === p.hours ? 'selected' : ''}
            onClick={() => choosePeriod(p.hours)}>{p.label}</button>)}</div>
            <button className={'date-button ' + (custom ? 'selected' : '')} onClick={() => setDateOpen(v => !v)}><CalendarDays size={16} />Fechas<ChevronDown size={14} /></button>
            {dateOpen && <form className="date-popover" onSubmit={applyDates}><strong>Intervalo personalizado</strong>
              <label>Desde<input type="date" required value={startDate} onChange={e => setStartDate(e.target.value)} /></label>
              <label>Hasta<input type="date" required value={endDate} onChange={e => setEndDate(e.target.value)} /></label>
              <button className="ask-button">Aplicar</button></form>}</div></div>
        <div className="stats-grid">
          <Stat title="Última lectura" value={number(data?.latest?.value)} caption={data?.latest ? shortDate(data.latest.time) + ' · ' + clockTime(data.latest.time) : 'Sin lectura'} icon={<Zap size={19} />} tone="coral" />
          <Stat title="Promedio" value={number(stats?.average)} caption="En el período seleccionado" icon={<Activity size={19} />} tone="teal" />
          <Stat title="Máximo" value={number(stats?.maximum)} caption="Pico del período" icon={<ArrowUpRight size={19} />} tone="purple" />
          <Stat title="Mediciones" value={number(stats?.samples)} caption="Lecturas únicas" icon={<Layers3 size={19} />} tone="blue" />
        </div>
        <div className="visual-grid"><Card className="chart-card"><div className="card-head"><div><div className="section-kicker">SERIE TEMPORAL</div><h2>Evolución de disponibilidad</h2>
          <p>Promedio por {bucket === 'minute' ? 'minuto' : bucket === 'hour' ? 'hora' : 'día'} · hora de Colombia</p></div><div className="chart-icon"><TrendingUp size={19} /></div></div>
          {chart.length ? <AreaChart className="area-chart" data={chart} index="label" categories={['Promedio']} colors={['teal']}
            valueFormatter={number} showLegend={false} yAxisWidth={66} showAnimation={false} /> :
            <div className="empty-chart">{loading ? 'Cargando mediciones…' : 'No hay mediciones para mostrar.'}</div>}
          <div className="chart-footer"><span><i />Promedio</span><span><Clock3 size={14} />{titleRange}</span></div></Card>
          <Card className="insight-card"><div className="section-kicker">DISTRIBUCIÓN</div><h2>Rango observado</h2>
            <p>Valores extremos del intervalo</p><div className="range-item"><div className="range-icon high"><ArrowUpRight size={18} /></div><div><span>Máximo</span><strong>{number(stats?.maximum)}</strong></div></div>
            <div className="range-track"><div /></div>
            <div className="range-item"><div className="range-icon low"><ArrowDownRight size={18} /></div><div><span>Mínimo</span><strong>{number(stats?.minimum)}</strong></div></div>
            <div className="insight-note"><Radio size={16} /><span>{demo ? 'Datos ilustrativos' : 'Actualización por eventos de Supabase'}</span></div></Card></div>
        <Card className="activity-card"><div className="card-head"><div><div className="section-kicker">DETALLE</div><h2>Últimos intervalos</h2></div>
          <span className="table-tag">{bucket === 'minute' ? 'Por minuto' : bucket === 'hour' ? 'Por hora' : 'Por día'}</span></div>
          <div className="table-scroll"><table><thead><tr><th>Intervalo</th><th>Promedio</th><th>Mínimo</th><th>Máximo</th><th>Lecturas</th></tr></thead>
            <tbody>{[...(data?.series || [])].reverse().slice(0, 5).map(b => <tr key={b.time}>
              <td>{shortDate(b.time)} · {clockTime(b.time)}</td><td>{number(b.average)}</td><td>{number(b.minimum)}</td><td>{number(b.maximum)}</td><td>{number(b.samples)}</td></tr>)}</tbody></table></div></Card>
        <footer>Rappi Makers · Trazabilidad <span><Check size={14} /> {demo ? 'Modo demostración' : 'Supabase'}</span></footer>
      </div></main>
    <Chat key={session?.user.id || 'guest'} open={chatOpen} close={() => setChatOpen(false)} session={session} range={range} demo={demo || !allowed} />
    {settings && <div className="chat-backdrop centered" onClick={() => setSettings(false)}><div className="settings-card" onClick={e => e.stopPropagation()}>
      <button className="icon-button close" onClick={() => setSettings(false)} aria-label="Cerrar"><X size={20} /></button>
      <div className="assistant-icon"><Database size={21} /></div><h2>Conexión de datos</h2>
      <p>{demo ? 'El panel está en modo demostración.' : 'El servidor tiene configurada la conexión de Supabase.'}</p>
      <ol><li>Configura las variables de Supabase en el servidor.</li><li>Aplica la migración SQL y autoriza los usuarios.</li>
        <li>Configura OpenAI y ejecuta el índice RAG.</li></ol><p>Consulta las instrucciones del README del repositorio.</p></div></div>}
  </div>;
}
