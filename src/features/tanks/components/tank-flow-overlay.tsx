import { useColorScheme, useTheme } from "@/core/theme/use-theme";
import { flowColors } from "@/core/theme/tokens";
import Svg, { Circle, G, Path, Polygon } from "react-native-svg";
import Animated, {
  useAnimatedProps,
  type SharedValue,
} from "react-native-reanimated";
import type { TankPosition } from "../types/tank";

type FlowDirection = "ingreso" | "salida";

export type TankConnection = {
  fromId: number;
  toId: number;
  direction: FlowDirection;
};

type TankFlowOverlayProps = {
  tankPositions: Record<number, TankPosition>;
  visibleConnections: TankConnection[];
  /** 0 → 1 loop. The particle always travels from the source to the destination. */
  flowProgress: SharedValue<number>;
  /** When enabled, keep the static route and arrows but skip the moving particles. */
  reducedMotion?: boolean;
};

type Point = { x: number; y: number };

type FlowPath = {
  key: string;
  svgPath: string;
  xs: number[];
  ys: number[];
  cumulative: number[];
  total: number;
  sourcePoint: Point;
  destinationKey: string;
  arrowPoints: string;
  sourceArmArrowPoints: string | null;
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const PARTICLES_PER_PATH = 2;
const PARTICLE_RADIUS = 4;
const TRUNK_STROKE_WIDTH = 2.8;
const ARROW_SIZE = 11;
const SOURCE_CHEVRON_SIZE = 7.5;
const BORDER_GAP_START = 3;
const BORDER_GAP_END = 4;
const CORNER_RADIUS = 14;
const CORNER_SAMPLES = 4;

function getHorizontalAnchor(
  position: TankPosition,
  targetX: number,
  gap: number,
): Point {
  const centerX = position.x + position.width / 2;
  const centerY = position.y + position.height / 2;
  const radius = Math.min(position.width, position.height) / 2;
  const directionX = targetX >= centerX ? 1 : -1;

  return {
    x: centerX + directionX * (radius + gap),
    y: centerY,
  };
}

function stepAlong(from: Point, to: Point, distance: number): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return from;
  const ratio = Math.min(distance / len, 1);
  return {
    x: from.x + dx * ratio,
    y: from.y + dy * ratio,
  };
}

function getArrowPoints(tip: Point, previous: Point, size = ARROW_SIZE) {
  const angle = Math.atan2(tip.y - previous.y, tip.x - previous.x);
  const baseX = tip.x - size * Math.cos(angle);
  const baseY = tip.y - size * Math.sin(angle);
  const spread = size * 0.56;
  const perpendicularX = -Math.sin(angle) * spread;
  const perpendicularY = Math.cos(angle) * spread;

  return `${tip.x},${tip.y} ${baseX + perpendicularX},${baseY + perpendicularY} ${baseX - perpendicularX},${baseY - perpendicularY}`;
}

function simplifyOrthogonalPoints(points: Point[]): Point[] {
  const deduped: Point[] = [];
  for (const point of points) {
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.hypot(point.x - prev.x, point.y - prev.y) > 0.5) {
      deduped.push(point);
    }
  }

  if (deduped.length <= 2) return deduped;

  const simplified: Point[] = [deduped[0]];
  for (let index = 1; index < deduped.length - 1; index += 1) {
    const prev = simplified[simplified.length - 1];
    const curr = deduped[index];
    const next = deduped[index + 1];
    const sameHorizontal =
      Math.abs(prev.y - curr.y) < 1 && Math.abs(curr.y - next.y) < 1;
    const sameVertical =
      Math.abs(prev.x - curr.x) < 1 && Math.abs(curr.x - next.x) < 1;
    if (!sameHorizontal && !sameVertical) {
      simplified.push(curr);
    }
  }
  simplified.push(deduped[deduped.length - 1]);
  return simplified;
}

function buildRoundedRoute(
  rawPoints: Point[],
  trimEndDistance: number,
): {
  svgPath: string;
  xs: number[];
  ys: number[];
  cumulative: number[];
  total: number;
} {
  const points = simplifyOrthogonalPoints(rawPoints);
  if (points.length < 2) {
    return { svgPath: "", xs: [], ys: [], cumulative: [0], total: 0 };
  }

  const lastIndex = points.length - 1;
  const finalSegLen = Math.hypot(
    points[lastIndex].x - points[lastIndex - 1].x,
    points[lastIndex].y - points[lastIndex - 1].y,
  );
  const effectiveTrim = Math.min(trimEndDistance, finalSegLen * 0.45);
  const trimmedEnd = stepAlong(
    points[lastIndex],
    points[lastIndex - 1],
    effectiveTrim,
  );
  const strokePoints = [...points.slice(0, lastIndex), trimmedEnd];

  const commands: string[] = [`M ${strokePoints[0].x} ${strokePoints[0].y}`];
  const sampled: Point[] = [strokePoints[0]];

  for (let index = 1; index < strokePoints.length - 1; index += 1) {
    const prev = strokePoints[index - 1];
    const corner = strokePoints[index];
    const next = strokePoints[index + 1];

    const inLen = Math.hypot(corner.x - prev.x, corner.y - prev.y);
    const outLen = Math.hypot(next.x - corner.x, next.y - corner.y);
    const radius = Math.min(CORNER_RADIUS, inLen * 0.45, outLen * 0.45);

    if (radius < 1) {
      commands.push(`L ${corner.x} ${corner.y}`);
      sampled.push(corner);
      continue;
    }

    const enter = stepAlong(corner, prev, radius);
    const exit = stepAlong(corner, next, radius);

    commands.push(`L ${enter.x} ${enter.y}`);
    commands.push(`Q ${corner.x} ${corner.y} ${exit.x} ${exit.y}`);

    for (let step = 0; step <= CORNER_SAMPLES; step += 1) {
      const t = step / CORNER_SAMPLES;
      const omt = 1 - t;
      sampled.push({
        x: omt * omt * enter.x + 2 * omt * t * corner.x + t * t * exit.x,
        y: omt * omt * enter.y + 2 * omt * t * corner.y + t * t * exit.y,
      });
    }
  }

  const endPoint = strokePoints[strokePoints.length - 1];
  commands.push(`L ${endPoint.x} ${endPoint.y}`);
  sampled.push(endPoint);

  const xs = sampled.map((point) => point.x);
  const ys = sampled.map((point) => point.y);
  const cumulative: number[] = [0];

  for (let index = 1; index < sampled.length; index += 1) {
    cumulative.push(
      cumulative[index - 1] +
        Math.hypot(
          sampled[index].x - sampled[index - 1].x,
          sampled[index].y - sampled[index - 1].y,
        ),
    );
  }

  return {
    svgPath: commands.join(" "),
    xs,
    ys,
    cumulative,
    total: cumulative[cumulative.length - 1],
  };
}

function FlowParticle({
  xs,
  ys,
  cumulative,
  total,
  progress,
  phase,
  color,
  haloColor,
}: {
  xs: number[];
  ys: number[];
  cumulative: number[];
  total: number;
  progress: SharedValue<number>;
  phase: number;
  color: string;
  haloColor: string;
}) {
  const animatedProps = useAnimatedProps(() => {
    const cycle = (progress.value + phase) % 1;
    const distance = cycle * total;
    let index = 1;

    while (index < cumulative.length - 1 && cumulative[index] < distance) {
      index += 1;
    }

    const segmentStart = cumulative[index - 1];
    const segmentLength = cumulative[index] - segmentStart;
    const rawPosition =
      segmentLength > 0 ? (distance - segmentStart) / segmentLength : 0;
    const position = Math.min(Math.max(rawPosition, 0), 1);

    return {
      cx: xs[index - 1] + (xs[index] - xs[index - 1]) * position,
      cy: ys[index - 1] + (ys[index] - ys[index - 1]) * position,
      // Fade in at the source and out cleanly as it reaches the arrowhead.
      opacity: Math.min(1, cycle * 10, (1 - cycle) * 10),
    };
  });

  return (
    <AnimatedCircle
      animatedProps={animatedProps}
      r={PARTICLE_RADIUS}
      fill={color}
      stroke={haloColor}
      strokeWidth={1.5}
    />
  );
}

export default function TankFlowOverlay({
  tankPositions,
  visibleConnections,
  flowProgress,
  reducedMotion = false,
}: TankFlowOverlayProps) {
  const scheme = useColorScheme();
  const theme = useTheme();
  const palette = flowColors[scheme];
  const trunkColor = palette.trunk;
  const flowColor = palette.flow;
  const readyConnections = visibleConnections.filter(
    ({ fromId, toId }) => tankPositions[fromId] && tankPositions[toId],
  );

  if (readyConnections.length === 0) return null;

  const direction = readyConnections[0].direction;
  const hubId =
    direction === "ingreso"
      ? readyConnections[0].toId
      : readyConnections[0].fromId;
  const hubPosition = tankPositions[hubId];
  const branches = readyConnections
    .filter(
      (connection) =>
        connection.fromId === hubId || connection.toId === hubId,
    )
    .map((connection) => {
      const tankId =
        connection.fromId === hubId ? connection.toId : connection.fromId;
      return { connection, tankId, position: tankPositions[tankId] };
    })
    .filter((branch) => branch.position);

  if (!hubPosition || branches.length === 0) return null;

  const hubCenterY = hubPosition.y + hubPosition.height / 2;
  const columns = Object.values(tankPositions)
    .map((position) => ({
      centerX: position.x + position.width / 2,
      left: position.x,
      right: position.x + position.width,
    }))
    .sort((first, second) => first.centerX - second.centerX)
    .reduce<{ centerX: number; left: number; right: number }[]>(
      (result, position) => {
        const column = result.find(
          (candidate) => Math.abs(candidate.centerX - position.centerX) < 4,
        );
        if (column) {
          column.left = Math.min(column.left, position.left);
          column.right = Math.max(column.right, position.right);
        } else {
          result.push({ ...position });
        }
        return result;
      },
      [],
    );

  const centralX =
    columns.length > 1
      ? (columns[0].right + columns[1].left) / 2
      : branches.reduce(
          (total, branch) =>
            total + branch.position.x + branch.position.width / 2,
          0,
        ) / branches.length;

  const hubStartPoint = getHorizontalAnchor(
    hubPosition,
    centralX,
    BORDER_GAP_START,
  );
  const hubEndPoint = getHorizontalAnchor(
    hubPosition,
    centralX,
    BORDER_GAP_END,
  );
  const hubSpinePoint: Point = { x: centralX, y: hubCenterY };

  const flowPaths = branches.map<FlowPath>(
    ({ connection, tankId, position }) => {
      const branchCenterY = position.y + position.height / 2;
      const isOutgoing = connection.fromId === hubId;
      const branchAnchor = getHorizontalAnchor(
        position,
        centralX,
        isOutgoing ? BORDER_GAP_END : BORDER_GAP_START,
      );
      const spinePoint: Point = { x: centralX, y: branchCenterY };

      // Always build the path in flow order: source → destination.
      const rawPoints: Point[] = isOutgoing
        ? [hubStartPoint, hubSpinePoint, spinePoint, branchAnchor]
        : [branchAnchor, spinePoint, hubSpinePoint, hubEndPoint];

      const simplified = simplifyOrthogonalPoints(rawPoints);
      const destination = simplified[simplified.length - 1];
      const previous = simplified[simplified.length - 2] ?? simplified[0];

      // En modo ingreso con múltiples orígenes, muestra un chevron discreto en cada ramal de salida.
      let sourceArmArrowPoints: string | null = null;
      if (!isOutgoing && branches.length > 1) {
        const armLen = Math.abs(spinePoint.x - branchAnchor.x);
        if (armLen >= 34) {
          const midArm = stepAlong(branchAnchor, spinePoint, armLen * 0.52);
          sourceArmArrowPoints = getArrowPoints(
            midArm,
            branchAnchor,
            SOURCE_CHEVRON_SIZE,
          );
        }
      }

      const route = buildRoundedRoute(rawPoints, ARROW_SIZE * 0.72);

      return {
        key: `${connection.fromId}-${connection.toId}-${tankId}-${connection.direction}`,
        ...route,
        sourcePoint: rawPoints[0],
        destinationKey: `${Math.round(destination.x)}:${Math.round(destination.y)}`,
        arrowPoints: getArrowPoints(destination, previous, ARROW_SIZE),
        sourceArmArrowPoints,
      };
    },
  );

  // Deduplica puntos de origen y puntas de flecha compartidos en el tanque central.
  const uniqueSources: Point[] = [];
  const seenSources = new Set<string>();
  const uniqueArrows: { key: string; points: string }[] = [];
  const seenDestinations = new Set<string>();

  for (const path of flowPaths) {
    const sourceKey = `${Math.round(path.sourcePoint.x)}:${Math.round(path.sourcePoint.y)}`;
    if (!seenSources.has(sourceKey)) {
      seenSources.add(sourceKey);
      uniqueSources.push(path.sourcePoint);
    }
    if (!seenDestinations.has(path.destinationKey)) {
      seenDestinations.add(path.destinationKey);
      uniqueArrows.push({ key: path.key, points: path.arrowPoints });
    }
  }

  return (
    <Svg
      pointerEvents="none"
      style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
    >
      <G>
        {/* 1. Tuberías continuas con codos redondeados */}
        {flowPaths.map((path) => (
          <Path
            key={`track-${path.key}`}
            d={path.svgPath}
            fill="none"
            stroke={trunkColor}
            strokeWidth={TRUNK_STROKE_WIDTH}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}

        {/* 2. Puntos de origen para identificar de dónde nace el flujo */}
        {uniqueSources.map((source, index) => (
          <Circle
            key={`source-${index}`}
            cx={source.x}
            cy={source.y}
            r={3.5}
            fill={flowColor}
            stroke={theme.background}
            strokeWidth={1.25}
          />
        ))}

        {/* 3. Chevrones discretos en ramales de origen (ingreso múltiple) */}
        {flowPaths.map((path) =>
          path.sourceArmArrowPoints ? (
            <Polygon
              key={`arm-${path.key}`}
              points={path.sourceArmArrowPoints}
              fill={flowColor}
            />
          ) : null,
        )}

        {/* 4. Puntas de flecha nítidas apuntando al tanque destino */}
        {uniqueArrows.map((arrow) => (
          <Polygon
            key={`arrow-${arrow.key}`}
            points={arrow.points}
            fill={flowColor}
          />
        ))}

        {/* 5. Partículas animadas recorriendo cada ruta */}
        {!reducedMotion &&
          flowPaths.map((path) =>
            path.total > 0
              ? Array.from({ length: PARTICLES_PER_PATH }, (_, index) => (
                  <FlowParticle
                    key={`${path.key}-p-${index}`}
                    xs={path.xs}
                    ys={path.ys}
                    cumulative={path.cumulative}
                    total={path.total}
                    progress={flowProgress}
                    phase={index / PARTICLES_PER_PATH}
                    color={flowColor}
                    haloColor={theme.background}
                  />
                ))
              : null,
          )}
      </G>
    </Svg>
  );
}
