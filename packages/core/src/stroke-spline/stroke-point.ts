import type { StrokePoint } from './types';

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
