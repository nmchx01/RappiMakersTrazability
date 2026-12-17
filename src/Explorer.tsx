import { useEffect, useMemo, useState } from 'react';
import { AreaChart, BarChart } from '@tremor/react';
import { Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, BarChart3, Database, Download,
  Gauge, Layers3, Search, ShieldCheck, TimerOff, Zap } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { number, type Dashboard } from './types';

type Range = { from: string; to: string };
type Bucket = { time: string; average: number; minimum: number; maximum: number; samples: number; low_pct?: number };
type Analysis = { stats: { count: number; average: number; minimum: number; peak: number; zeros: number; low_pct: number; high_pct: number };
  peak_time: string | null; gaps: number; hours: Bucket[]; days: Bucket[]; by_hour: { hour: number; average: number }[] };
type Reading = { observed_at: string; value: number; source_files: string[]; plot_name: string; metric: string };
type Page = { count: number; rows: Reading[] };
const fmt = (n: number | null | undefined) => n == null ? '—' : number(n);
const utc = (s: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', ...options }).format(new Date(s));
const day = (s: string) => utc(s, { day: '2-digit', month: 'short' });
const stamp = (s: string) => utc(s, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const isoDay = (s: string) => s.slice(0, 10);

function demoAnalysis(data: Dashboard): Analysis {
  const hours = data.series;
  const stats = data.stats;
  return { stats: { count: stats.samples, average: stats.average, minimum: stats.minimum, peak: stats.maximum,
    zeros: 0, low_pct: 0, high_pct: 12 }, peak_time: hours.at(-1)?.time || null, gaps: 0,
    hours, days: hours, by_hour: hours.slice(0,24).map((b, i) => ({ hour: i, average: b.average })) };
}
function csvCell(value: unknown) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export default function Explorer({ db, allowed, demo, data, range, revision }: {
  db: SupabaseClient | null; allowed: boolean; demo: boolean; data: Dashboard | null; range: Range | null; revision: number;
}) {
  const [tab, setTab] = useState<'general' | 'detail' | 'records'>('general');
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [failure, setFailure] = useState('');
  const [query, setQuery] = useState(''); const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all'); const [page, setPage] = useState(0);
  const [records, setRecords] = useState<Page>({ count: 0, rows: [] });
  const [exporting, setExporting] = useState(false);
  const rangeKey = range ? range.from + '/' + range.to : '';
  useEffect(() => {
    if (demo && data) { setAnalysis(demoAnalysis(data)); return; }
    if (!db || !allowed || !range) { setAnalysis(null); return; }
    let active = true;
    void db.rpc('availability_exploration', { p_from: range.from, p_to: range.to }).then(({ data, error }) => {
      if (!active) return;
      if (error) { setFailure('No se pudo cargar el análisis.'); setAnalysis(null); }
      else { setFailure(''); setAnalysis(data as Analysis); }
    });
    return () => { active = false; };
  }, [db, allowed, demo, data, rangeKey, revision]);
  useEffect(() => { const timer = setTimeout(() => { setSearch(query.trim()); setPage(0); }, 300); return () => clearTimeout(timer); }, [query]);
  useEffect(() => {
    if (tab !== 'records' || !db || !allowed || !range) { setRecords({ count: 0, rows: [] }); return; }
    let active = true;
    void db.rpc('availability_records', { p_from: range.from, p_to: range.to, p_query: search,
      p_status: status, p_offset: page * 50, p_limit: 50 }).then(({ data, error }) => {
      if (!active) return;
      if (error) setFailure('No se pudieron cargar los registros.');
      else { setFailure(''); setRecords(data as Page); }
    });
    return () => { active = false; };
  }, [tab, db, allowed, rangeKey, search, status, page, revision]);
  async function download() {
    if (!db || !range || !allowed || exporting) return;
    setExporting(true);
    try {
      const lines = ['fecha_utc,valor,estado,archivos_origen'];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await db.rpc('availability_records', { p_from: range.from, p_to: range.to,
          p_query: search, p_status: status, p_offset: offset, p_limit: 1000 });
        if (error) throw error;
        const result = data as Page;
        for (const r of result.rows) {
          const peak = analysis?.stats.peak || 0;
          const state = r.value === 0 ? 'Caída total' : r.value < peak * .1 ? 'Bajo' : 'Normal';
          lines.push([r.observed_at, r.value, state, r.source_files.join(' | ')].map(csvCell).join(','));
        }
        if (offset + result.rows.length >= result.count || !result.rows.length) break;
      }
      const url = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a'); link.href = url; link.download = 'disponibilidad.csv'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setFailure('No se pudo exportar el CSV.'); } finally { setExporting(false); }
  }
  const heat = useMemo(() => {
    const hours = analysis?.hours || [];
    const days = [...new Set(hours.map(b => isoDay(b.time)))].slice(-31);
    const values = new Map(hours.map(b => [isoDay(b.time) + '-' + new Date(b.time).getUTCHours(), b.average]));
    return { days, values };
  }, [analysis]);
  const s = analysis?.stats;
  const line = (analysis?.hours || []).map(b => ({ Hora: stamp(b.time), Promedio: Math.round(b.average) }));
  const hourly = (analysis?.by_hour || []).map(b => ({ Hora: String(b.hour).padStart(2,'0') + ':00', Promedio: Math.round(b.average) }));
  const daily = (analysis?.days || []).map(b => ({ Día: day(b.time), Promedio: Math.round(b.average) }));
  const cards = s ? [
    ['Visibilidad promedio', fmt(s.average), 'Tiendas por lectura', <Activity />, 'orange'],
    ['Pico de visibilidad', fmt(s.peak), analysis?.peak_time ? stamp(analysis.peak_time) + ' UTC' : 'Sin datos', <ArrowUpRight />, 'coral'],
    ['Lecturas bajo 10 %', s.low_pct + ' %', 'Del total de lecturas', <AlertTriangle />, 'amber'],
    ['Lecturas en cero', fmt(s.zeros), 'Caídas totales', <ArrowDownRight />, 'red'],
    ['Alta visibilidad', s.high_pct + ' %', 'Lecturas ≥ 90 % del pico', <Gauge />, 'green'],
    ['Cortes de captura', fmt(analysis?.gaps), 'Huecos mayores a 1 min', <TimerOff />, 'violet'],
  ] : [];
  return <section className="explorer">
    <div className="explorer-tabs" role="tablist" aria-label="Exploración de datos">
      {([['general','Resumen general'],['detail','Detalle'],['records','Registros']] as const).map(([id,label]) =>
        <button role="tab" aria-selected={tab === id} className={tab === id ? 'chosen' : ''} key={id} onClick={() => setTab(id)}>{label}</button>)}
    </div>
    {failure && <div className="notice error">{failure}</div>}
    {tab === 'general' && <div role="tabpanel">
      {s && s.count > 0 ? <>
        <div className="takeaways"><div className="takeaway-icon"><Zap size={19} /></div><div><div className="section-kicker">LECTURA EJECUTIVA</div>
          <h2>Lo más importante</h2><ul>
            <li><b>Nivel general.</b> Promedio de {fmt(s.average)} tiendas visibles por lectura.</li>
            <li><b>Pico.</b> {fmt(s.peak)} tiendas visibles{analysis?.peak_time ? ' el ' + stamp(analysis.peak_time) + ' UTC' : ''}.</li>
            <li><b>Alertas.</b> {s.low_pct} % de las lecturas estuvieron bajo el 10 % del pico y {fmt(s.zeros)} fueron cero.</li>
            <li><b>Calidad.</b> Se detectaron {fmt(analysis?.gaps)} huecos de captura mayores a un minuto.</li>
          </ul></div></div>
        <div className="metric-grid">{cards.map(([title,value,caption,icon,tone], i) =>
          <article className="metric-card" key={i}><div className={'metric-symbol ' + tone}>{icon}</div>
            <span>{title}</span><strong>{value}</strong><small>{caption}</small></article>)}</div>
        <div className="explore-card"><div className="explore-head"><div><div className="section-kicker">TENDENCIA</div><h2>Visibilidad a lo largo del tiempo</h2><p>Promedio por hora · UTC</p></div><div className="metric-symbol orange"><Activity size={20}/></div></div>
          <AreaChart className="explore-chart" data={line} index="Hora" categories={['Promedio']} colors={['orange']} showLegend={false} valueFormatter={fmt} showAnimation={false} yAxisWidth={68} /></div>
      </> : <div className="empty-state">{allowed || demo ? 'No hay mediciones en este intervalo.' : 'Inicia sesión con un usuario autorizado para consultar los datos.'}</div>}
    </div>}
    {tab === 'detail' && <div role="tabpanel" className="detail-stack">
      {line.length ? <>
        <div className="explore-card"><h2>Visibilidad por hora</h2><p>Promedio cronológico · UTC</p>
          <AreaChart className="explore-chart" data={line} index="Hora" categories={['Promedio']} colors={['orange']} showLegend={false} valueFormatter={fmt} yAxisWidth={68} /></div>
        <div className="detail-grid"><div className="explore-card"><h2>Promedio por hora del día</h2><p>Hora UTC</p>
          <BarChart className="small-chart" data={hourly} index="Hora" categories={['Promedio']} colors={['orange']} showLegend={false} valueFormatter={fmt} /></div>
          <div className="explore-card"><h2>Promedio por día</h2><p>Día UTC</p>
            <BarChart className="small-chart" data={daily} index="Día" categories={['Promedio']} colors={['rose']} showLegend={false} valueFormatter={fmt} /></div></div>
        <div className="explore-card"><h2>Mapa de calor</h2><p>Hora frente a día · últimos 31 días del intervalo</p>
          <div className="table-scroll"><table className="heat-table"><thead><tr><th>Hora</th>{heat.days.map(d => <th key={d}>{day(d + 'T00:00:00Z')}</th>)}</tr></thead>
            <tbody>{Array.from({ length: 24 }, (_, h) => <tr key={h}><th>{String(h).padStart(2,'0')}:00</th>{heat.days.map(d => {
              const v = heat.values.get(d + '-' + h); const ratio = v == null || !s?.peak ? 0 : Math.min(1, v / s.peak);
              return <td key={d} style={v == null ? {} : { backgroundColor: 'rgba(255, 82, 0,' + (.08 + ratio * .85) + ')', color: ratio > .55 ? '#fff' : '#642800' }}>{v == null ? '—' : (v / 1e6).toFixed(1) + ' M'}</td>;
            })}</tr>)}</tbody></table></div></div>
        <div className="explore-card"><h2>Resumen diario</h2><div className="table-scroll"><table><thead><tr>
          <th>Día</th><th>Lecturas</th><th>Promedio</th><th>Mínimo</th><th>Máximo</th><th>% bajo</th></tr></thead>
          <tbody>{analysis?.days.map(d => <tr key={d.time}><td>{day(d.time)}</td><td>{fmt(d.samples)}</td><td>{fmt(d.average)}</td>
            <td>{fmt(d.minimum)}</td><td>{fmt(d.maximum)}</td><td>{d.low_pct} %</td></tr>)}</tbody></table></div></div>
      </> : <div className="empty-state">No hay datos para este intervalo.</div>}
    </div>}
    {tab === 'records' && <div role="tabpanel" className="explore-card records-card"><div className="explore-head"><div>
      <div className="section-kicker">DATOS DE ORIGEN</div><h2>Registros de disponibilidad</h2><p>Consulta y descarga las lecturas del intervalo.</p></div></div>
      <div className="record-tools"><label className="search-field"><Search size={17}/><input placeholder="Buscar fecha o archivo…" value={query} onChange={e => setQuery(e.target.value)} /></label>
        <select aria-label="Estado" value={status} onChange={e => { setStatus(e.target.value); setPage(0); }}><option value="all">Todos los estados</option>
          <option value="zero">Caída total</option><option value="low">Bajo</option><option value="normal">Normal</option></select>
        <button className="ask-button" onClick={() => void download()} disabled={!allowed || exporting}><Download size={16}/>{exporting ? 'Exportando…' : 'Descargar CSV'}</button></div>
      <div className="record-count"><Database size={14}/> {fmt(records.count)} registros</div>
      <div className="table-scroll"><table><thead><tr><th>Fecha y hora UTC</th><th>Tiendas visibles</th><th>Estado</th><th>Archivo de origen</th></tr></thead>
        <tbody>{records.rows.map(r => { const st = r.value === 0 ? 'zero' : r.value < (s?.peak || 0) * .1 ? 'low' : 'normal';
          return <tr key={r.plot_name + r.metric + r.observed_at}><td>{stamp(r.observed_at)}</td><td>{fmt(r.value)}</td>
            <td><span className={'tag ' + st}>{st === 'zero' ? 'Caída total' : st === 'low' ? 'Bajo' : 'Normal'}</span></td>
            <td className="source-cell" title={r.source_files.join(', ')}>{r.source_files[0]}{r.source_files.length > 1 ? ' +' + (r.source_files.length - 1) : ''}</td></tr>;
        })}</tbody></table></div>
      <div className="pager"><span>Página {page + 1} de {Math.max(1, Math.ceil(records.count / 50))}</span>
        <button disabled={page === 0} onClick={() => setPage(p => p-1)}>Anterior</button>
        <button disabled={(page+1)*50 >= records.count} onClick={() => setPage(p => p+1)}>Siguiente</button></div>
    </div>}
    <div className="explore-foot"><ShieldCheck size={14}/> Datos protegidos por Supabase <span><BarChart3 size={14}/> Tremor</span></div>
  </section>;
}
