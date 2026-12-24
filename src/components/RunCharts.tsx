import { useRepo, type Outing } from '@/db';
import { Card, Section, Text } from '@/design/ui';
import { clock } from '@/domain/dates';
import { formatPace } from '@/domain/evidence';
import { pace } from '@/domain/outings';
import { heightSeries, paceLimit, paceSeries } from '@/domain/route';

import { DistanceChart } from './DistanceChart';

/** Metres above or below the start. */
const signed = (metres: number) => { const n = Math.round(metres); return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)} m`; };

/** Pace and height along the way, worked out from the saved routes of one session. Without a route there is nothing to draw. */
export function RunCharts({ outings }: { outings: readonly Outing[] }) {
  const { data } = useRepo(async (repo) => (await Promise.all(outings.map(async (outing) => ({ outing, route: await repo.route(outing.id) })))).flatMap(({ outing, route }) => (route ? [{ outing, route }] : [])), outings.map((o) => o.id).join());
  if (!data?.length) return null;
  const legs = data.flatMap((d) => d.route);
  const speeds = paceSeries(legs), heights = heightSeries(legs);
  if (!speeds.length) return null;
  const sum = (key: 'metres' | 'seconds') => data.reduce((n, d) => n + d.outing[key], 0);
  const paces = speeds.map((s) => s.value), levels = heights.map((s) => s.value);
  const [low, high] = [Math.min(...levels), Math.max(...levels)];
  return (
    <>
      <Section title="Pace"><Card>
        <DistanceChart id="pace" series={speeds} sizes={[5, 10, 15, 30, 60]} limit={paceLimit(legs)} invert format={formatPace} tick={clock}
          headline={formatPace(pace(sum('metres'), sum('seconds')) ?? 0)} detail="On average. The higher the line, the faster you were." at={(km) => `After ${km}`}
          summary={`Chart of your pace, from ${clock(Math.min(...paces))} to ${formatPace(Math.max(...paces))}`} />
      </Card></Section>
      <Section title="Elevation"><Card>
        {heights.length ? (
          <DistanceChart id="height" series={heights} sizes={[5, 10, 20, 50, 100]} format={signed} tick={signed}
            headline={`${Math.round(high - low)} m`} detail="Between the lowest and the highest place. Rough, because phones measure height poorly." at={(km) => `After ${km}, compared with the start`}
            summary={`Chart of the height, from ${signed(low)} to ${signed(high)} compared with the start`} />
        ) : <Text tone="soft">Your phone measured too few heights on this run.</Text>}
      </Card></Section>
    </>
  );
}
