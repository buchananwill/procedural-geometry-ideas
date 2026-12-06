import type { Vector2 } from '../straight-skeleton/types';
import type { StrokePoint } from './types';

export function distanceBetween(a: Vector2, b: Vector2): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

/** A fresh `{ x, y }` copy of a point's position, dropping any time and pressure it carries. */
export function positionOf(p: Vector2): Vector2 {
    return { x: p.x, y: p.y };
}

export function lerpStrokePoint(a: StrokePoint, b: StrokePoint, t: number): StrokePoint {
    const point: StrokePoint = {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        t: a.t + (b.t - a.t) * t,
    };
    if (a.pressure !== undefined && b.pressure !== undefined) {
        point.pressure = a.pressure + (b.pressure - a.pressure) * t;
    }
    return point;
}
