import type { Vector2 } from '@proc-geo/core';

/** Konva's flat `[x0, y0, x1, y1, ...]` form of a point list. */
export function flattenPoints(points: Vector2[]): number[] {
    return points.flatMap((p) => [p.x, p.y]);
}
