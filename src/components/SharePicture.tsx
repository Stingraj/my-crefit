import type { Ref } from 'react';
import Svg, { Path, Rect, Text as SvgText } from 'react-native-svg';

import { font, light } from '@/design/tokens';
import { clock, fromDay, type Day } from '@/domain/dates';
import { fitTitle } from '@/domain/fitTitle';
import { distanceText, kmh, type Trip } from '@/domain/outings';
import { shareable } from '@/domain/route';
import { boxOf, flatten, simplify, usesSpeed, type Kind, type RouteLeg } from '@/domain/track';

/** Size of the shared file. Everything below is measured in these pixels. */
export const PICTURE = { width: 1080, height: 1350 } as const;
const EDGE = 80;
const ROOM = PICTURE.width - 2 * EDGE;
const ROUTE_BOTTOM = 1030;

/**
 * The picture of a run, walk, ride or skate that can be shared. Hidden places are cut from the points before anything
 * is drawn, so they are nowhere in it. It has no streets and no time of day.
 */
export function SharePicture({ kind, title, day, trip, routes, width, ref }: {
  kind: Kind; title: string; day: Day; trip: Pick<Trip, 'metres' | 'seconds' | 'pace'>;
  /** One route for each recording of the session. */
  routes: readonly RouteLeg[][]; width: number; ref?: Ref<Svg>;
}) {
  const name = fitTitle(title, ROOM);
  const dayAt = EDGE + name.lines.length * name.size * 1.15 + 50;
  const top = dayAt + 60;
  const flat = flatten(shareable(routes));
  const box = boxOf(flat);
  const scale = Math.min(ROOM, ROUTE_BOTTOM - top) / box.size;
  const line = flat.map((leg) => simplify(leg, 1 / scale).map(([x, y], i) => `${i ? 'L' : 'M'}${((x - box.x) * scale + PICTURE.width / 2).toFixed(1)} ${((y - box.y) * scale + (top + ROUTE_BOTTOM) / 2).toFixed(1)}`).join('')).join('');
  const figures = [
    { label: 'Distance', value: distanceText(trip.metres) },
    ...(trip.seconds ? [{ label: 'Time', value: clock(trip.seconds) }] : []),
    ...(trip.pace ? [usesSpeed(kind) ? { label: 'Average speed', value: kmh(1000 / trip.pace) } : { label: 'Pace per km', value: clock(trip.pace) }] : []),
  ];
  return (
    <Svg ref={ref} width={width} height={(width * PICTURE.height) / PICTURE.width} viewBox={`0 0 ${PICTURE.width} ${PICTURE.height}`} testID="picture">
      <Rect width={PICTURE.width} height={PICTURE.height} fill={light.stage} />
      {name.lines.map((text, i) => <SvgText key={i} x={EDGE} y={EDGE + (i + 0.8) * name.size * 1.15} fontFamily={font.heavy} fontSize={name.size} fill={light.onStage}>{text}</SvgText>)}
      <SvgText x={EDGE} y={dayAt} fontFamily={font.regular} fontSize={36} fill={light.onStageSoft}>{fromDay(day).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</SvgText>
      {line ? <Path d={line} fill="none" stroke={light.accent} strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" testID="picture-route" /> : null}
      {figures.map(({ label, value }, i) => {
        // Next to each other below the route, or large and below each other when there is no route.
        const at = line ? { x: EDGE + i * 320, y: 1165, size: 56 } : { x: EDGE, y: 560 + i * 240, size: 120 };
        return [
          <SvgText key={label} x={at.x} y={at.y} fontFamily={font.display} fontSize={at.size} fill={light.onStage}>{value}</SvgText>,
          <SvgText key={`${label} name`} x={at.x} y={at.y + 50} fontFamily={font.regular} fontSize={34} fill={light.onStageSoft}>{label}</SvgText>,
        ];
      })}
      <SvgText x={EDGE} y={1290} fontFamily={font.heavy} fontSize={36} fill={light.accent}>MOTION</SvgText>
    </Svg>
  );
}
