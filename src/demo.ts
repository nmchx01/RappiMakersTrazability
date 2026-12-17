import { bucketFor, rangeFor, type Bounds, type Dashboard } from './types';
export const demoBounds: Bounds = {
  first: '2026-02-01T11:11:20Z', last: '2026-02-11T20:00:00Z', count: 67141,
};
// Illustrative only. Never presented as a live database response.
export function demoDashboard(hours: number): Dashboard {
  const { from, to } = rangeFor(demoBounds.last!, hours);
  const start = Date.parse(from), end = Date.parse(to);
  const bucket = bucketFor(hours);
  const step = bucket === 'minute' ? 60000 : bucket === 'hour' ? 3600000 : 86400000;
  const series = [];
  for (let t = Math.ceil(start / step) * step, i = 0; t < end; t += step, i++) {
    const wave = Math.sin(i * .43) * 140000 + Math.cos(i * .19) * 210000;
    const value = Math.round(4850000 + wave + Math.sin(i * .08) * 160000 + i * 480);
    series.push({ time: new Date(t).toISOString(), average: value, minimum: value - 42000,
      maximum: value + 57000, samples: bucket === 'minute' ? 6 : bucket === 'hour' ? 360 : 8640 });
  }
  const latest = series.at(-1)!;
  return { series, latest: { time: demoBounds.last!, value: Math.round(latest.average) },
    stats: { average: series.reduce((a, b) => a + b.average, 0) / series.length,
      minimum: Math.min(...series.map(x => x.minimum)), maximum: Math.max(...series.map(x => x.maximum)),
      samples: series.reduce((a, b) => a + b.samples, 0) } };
}
