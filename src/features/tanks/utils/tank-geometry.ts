import { CirclePoint, TankPosition } from "../types/tank";

export function getCircleBorderPoint(position: TankPosition, point: CirclePoint) {
    const centerX = position.x + position.width / 2;
    const centerY = position.y + position.height / 2;
    const pointLength = Math.hypot(point.x, point.y);
    const radius = Math.min(position.width, position.height) / 2;

    if (pointLength === 0) {
        return { x: centerX, y: centerY };
    }

    return {
        x: centerX + (point.x / pointLength) * radius,
        y: centerY + (point.y / pointLength) * radius,
    };
}