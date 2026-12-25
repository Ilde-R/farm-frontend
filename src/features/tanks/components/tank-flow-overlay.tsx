import { useColorScheme } from "@/core/theme/use-theme";
import { flowColors } from "@/core/theme/tokens";
import Svg, { Circle, G, Line, Polygon, Polyline } from "react-native-svg";
import Animated, {
    useAnimatedProps,
    type SharedValue,
} from "react-native-reanimated";
import { getCircleBorderPoint } from "../utils/tank-geometry";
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
    xs: number[];
    ys: number[];
    cumulative: number[];
    total: number;
    arrowPoints: string;
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const PARTICLES_PER_PATH = 2;
const PARTICLE_RADIUS = 3.5;
const TRUNK_STROKE_WIDTH = 3;

function buildFlowPath(points: Point[]): Omit<FlowPath, "key" | "arrowPoints"> {
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const cumulative: number[] = [0];

    for (let index = 1; index < points.length; index += 1) {
        cumulative.push(
            cumulative[index - 1] +
                Math.hypot(
                    points[index].x - points[index - 1].x,
                    points[index].y - points[index - 1].y,
                ),
        );
    }

    return { xs, ys, cumulative, total: cumulative[cumulative.length - 1] };
}

function getArrowPoints(tip: Point, previous: Point, size = 7) {
    const angle = Math.atan2(tip.y - previous.y, tip.x - previous.x);
    const baseX = tip.x - size * Math.cos(angle);
    const baseY = tip.y - size * Math.sin(angle);
    const spread = size * 0.6;
    const perpendicularX = -Math.sin(angle) * spread;
    const perpendicularY = Math.cos(angle) * spread;

    return `${tip.x},${tip.y} ${baseX + perpendicularX},${baseY + perpendicularY} ${baseX - perpendicularX},${baseY - perpendicularY}`;
}

function FlowParticle({
    xs,
    ys,
    cumulative,
    total,
    progress,
    phase,
    color,
}: {
    xs: number[];
    ys: number[];
    cumulative: number[];
    total: number;
    progress: SharedValue<number>;
    phase: number;
    color: string;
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
            // Fade in at the source and out at the destination.
            opacity: Math.min(1, cycle * 12, (1 - cycle) * 12),
        };
    });

    return (
        <AnimatedCircle
            animatedProps={animatedProps}
            r={PARTICLE_RADIUS}
            fill={color}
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
    const palette = flowColors[scheme];
    const trunkColor = palette.trunk;
    const flowColor = palette.flow;
    const readyConnections = visibleConnections.filter(
        ({ fromId, toId }) => tankPositions[fromId] && tankPositions[toId],
    );

    if (readyConnections.length === 0) return null;

    const hubId =
        readyConnections[0].direction === "ingreso"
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

    const hubCenterX = hubPosition.x + hubPosition.width / 2;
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
                    (candidate) =>
                        Math.abs(candidate.centerX - position.centerX) < 2,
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
                      total +
                      branch.position.x +
                      branch.position.width / 2,
                  0,
              ) / branches.length;
    const hubPoint = getCircleBorderPoint(hubPosition, {
        x: centralX - hubCenterX,
        y: 0,
    });
    const firstBranchY = Math.min(
        hubCenterY,
        ...branches.map(
            (branch) => branch.position.y + branch.position.height / 2,
        ),
    );
    const lastBranchY = Math.max(
        hubCenterY,
        ...branches.map(
            (branch) => branch.position.y + branch.position.height / 2,
        ),
    );
    const hasUpperBranches = branches.some(
        (branch) =>
            branch.position.y + branch.position.height / 2 < hubCenterY,
    );
    const hasLowerBranches = branches.some(
        (branch) =>
            branch.position.y + branch.position.height / 2 > hubCenterY,
    );

    const flowPaths = branches.map<FlowPath>(({ connection, tankId, position }) => {
        const branchCenterX = position.x + position.width / 2;
        const branchCenterY = position.y + position.height / 2;
        const branchPoint = getCircleBorderPoint(position, {
            x: centralX - branchCenterX,
            y: 0,
        });
        const spinePoint = { x: centralX, y: branchCenterY };
        const hubSpinePoint = { x: centralX, y: hubCenterY };

        // Always build the path in flow order: source → destination.
        const flowPoints =
            connection.fromId === hubId
                ? [hubPoint, hubSpinePoint, spinePoint, branchPoint]
                : [branchPoint, spinePoint, hubSpinePoint, hubPoint];

        const destination = flowPoints[flowPoints.length - 1];
        const previous = flowPoints[flowPoints.length - 2];

        return {
            key: `${connection.fromId}-${connection.toId}-${tankId}-${connection.direction}`,
            ...buildFlowPath(flowPoints),
            arrowPoints: getArrowPoints(destination, previous),
        };
    });

    return (
        <Svg
            pointerEvents="none"
            style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
        >
            <G>
                <Line
                    x1={hubPoint.x}
                    y1={hubPoint.y}
                    x2={centralX}
                    y2={hubCenterY}
                    stroke={trunkColor}
                    strokeOpacity={0.55}
                    strokeWidth={TRUNK_STROKE_WIDTH}
                    strokeLinecap="round"
                />
                {hasUpperBranches && (
                    <Line
                        x1={centralX}
                        y1={firstBranchY}
                        x2={centralX}
                        y2={hubCenterY}
                        stroke={trunkColor}
                        strokeOpacity={0.55}
                        strokeWidth={TRUNK_STROKE_WIDTH}
                        strokeLinecap="round"
                    />
                )}
                {hasLowerBranches && (
                    <Line
                        x1={centralX}
                        y1={hubCenterY}
                        x2={centralX}
                        y2={lastBranchY}
                        stroke={trunkColor}
                        strokeOpacity={0.55}
                        strokeWidth={TRUNK_STROKE_WIDTH}
                        strokeLinecap="round"
                    />
                )}
                {branches.map(({ connection, tankId, position }) => {
                    const targetCenterX = position.x + position.width / 2;
                    const targetCenterY = position.y + position.height / 2;
                    const targetPoint = getCircleBorderPoint(position, {
                        x: centralX - targetCenterX,
                        y: 0,
                    });
                    const branchPoints = `${centralX},${targetCenterY} ${targetPoint.x},${targetPoint.y}`;

                    return (
                        <Polyline
                            key={`${connection.fromId}-${connection.toId}-${connection.direction}-${tankId}`}
                            points={branchPoints}
                            fill="none"
                            stroke={trunkColor}
                            strokeOpacity={0.55}
                            strokeWidth={TRUNK_STROKE_WIDTH}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    );
                })}

                {flowPaths.map((path) => (
                    <G key={path.key}>
                        <Polygon points={path.arrowPoints} fill={flowColor} />
                        {!reducedMotion &&
                            Array.from(
                                { length: PARTICLES_PER_PATH },
                                (_, index) => (
                                    <FlowParticle
                                        key={index}
                                        xs={path.xs}
                                        ys={path.ys}
                                        cumulative={path.cumulative}
                                        total={path.total}
                                        progress={flowProgress}
                                        phase={index / PARTICLES_PER_PATH}
                                        color={flowColor}
                                    />
                                ),
                            )}
                    </G>
                ))}
            </G>
        </Svg>
    );
}
