import type { Ref } from 'react';
import Svg, { Path, Rect, Text as SvgText } from 'react-native-svg';

import type { Run } from '@/db';
import { dark, font, palette } from '@/design/tokens';
import { clock, fromDay } from '@/domain/dates';
import { fitTitle } from '@/domain/fitTitle';
import { fitRoute, linePath } from '@/domain/mapView';
import { HIDDEN_METRES, summary, trimEnds } from '@/domain/route';

/** Size of the shared file. Everything below is measured in these pixels. */
export const PICTURE = { width: 1080, height: 1350 } as const;
const EDGE = 80;
const ROOM = PICTURE.width - 2 * EDGE;
const ROUTE_BOTTOM = 1040;

/**
 * The picture of a run that can be shared. The hidden ends are cut from the points before anything is drawn,
 * so they are nowhere in it. It has no streets and no time of day.
 */
export function RunPicture({ run, width, ref }: { run: Run; width: number; ref?: Ref<Svg> }) {
  const total = summary(run.points);
  const title = fitTitle(run.title, ROOM);
  const day = fromDay(run.day).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const dayAt = EDGE + title.lines.length * title.size * 1.15 + 50;
  const top = dayAt + 50;
  const route = fitRoute(trimEnds(run.points, HIDDEN_METRES), ROOM, ROUTE_BOTTOM - top, 10).line.map(([x, y]) => [x + EDGE, y + top] as const);
  const figures = [
    { name: 'Distance', value: `${(total.metres / 1000).toFixed(1)} km` },
    { name: 'Time', value: clock(total.seconds) },
    ...(total.pace === null ? [] : [{ name: 'Pace per km', value: clock(total.pace) }]),
  ];
  return (
    <Svg ref={ref} width={width} height={(width * PICTURE.height) / PICTURE.width} viewBox={`0 0 ${PICTURE.width} ${PICTURE.height}`} testID="picture">
      <Rect width={PICTURE.width} height={PICTURE.height} fill={palette.indigo} />
      {title.lines.map((text, i) => (
        <SvgText key={i} x={EDGE} y={EDGE + title.size * (0.85 + i * 1.15)} fontFamily={font.semibold} fontSize={title.size} fill={palette.paper}>{text}</SvgText>
      ))}
      <SvgText x={EDGE} y={dayAt} fontFamily={font.regular} fontSize={36} fill={dark.soft}>{day}</SvgText>
      {route.length ? <Path d={linePath(route)} fill="none" stroke={palette.turmeric} strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" testID="picture-route" /> : null}
      {figures.map(({ name, value }, i) => {
        // Next to each other below the route, or large and below each other when there is no route.
        const at = route.length ? { x: EDGE + i * 320, y: 1165, size: 54 } : { x: EDGE, y: 560 + i * 240, size: 120 };
        return [
          <SvgText key={name} x={at.x} y={at.y} fontFamily={font.wide} fontSize={at.size} fill={palette.paper}>{value}</SvgText>,
          <SvgText key={`${name}-name`} x={at.x} y={at.y + 50} fontFamily={font.regular} fontSize={34} fill={dark.soft}>{name}</SvgText>,
        ];
      })}
      <SvgText x={EDGE} y={1290} fontFamily={font.semibold} fontSize={34} fill={palette.paper}>MOTION</SvgText>
    </Svg>
  );
}
