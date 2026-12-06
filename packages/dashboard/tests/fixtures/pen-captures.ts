import type { StrokePoint, Vector2 } from '@proc-geo/core';

/** Pointer-event spacing and cadence: a sample every 1.5 px of arc length, 8 ms apart. */
const CAPTURE_SPACING = 1.5;
const CAPTURE_INTERVAL_MS = 8;

/** A capture along a polyline: a sample every 1.5 px of arc length per segment, and every vertex. */
export function traceCapture(vertices: Vector2[]): StrokePoint[] {
    const out: StrokePoint[] = [];
    const push = (x: number, y: number) => out.push({ x, y, t: out.length * CAPTURE_INTERVAL_MS });
    push(vertices[0].x, vertices[0].y);
    for (let i = 1; i < vertices.length; i++) {
        const a = vertices[i - 1];
        const b = vertices[i];
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        const ux = (b.x - a.x) / length;
        const uy = (b.y - a.y) / length;
        for (let k = 1; k * CAPTURE_SPACING < length; k++) {
            push(a.x + ux * k * CAPTURE_SPACING, a.y + uy * k * CAPTURE_SPACING);
        }
        push(b.x, b.y);
    }
    return out;
}

/** Vertices along a circular arc, ends included, a chord of at most 1.5 px apart. */
export function arcVertices(center: Vector2, radius: number, startRad: number, sweepRad: number): Vector2[] {
    const count = Math.ceil((Math.abs(sweepRad) * radius) / CAPTURE_SPACING);
    return Array.from({ length: count + 1 }, (_, i) => {
        const angle = startRad + (sweepRad * i) / count;
        return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) };
    });
}

export function points(...coords: [number, number][]): Vector2[] {
    return coords.map(([x, y]) => ({ x, y }));
}

/** Out along a diagonal, then straight back over the last half of it: one erase. */
export function diagonalOutAndBack(): StrokePoint[] {
    return traceCapture(points([40, 40], [240, 140], [140, 90]));
}

/** Out, a tight turn, and back 6 px alongside: inside the corridor, so one erase. */
export function hairpinCapture(): StrokePoint[] {
    return traceCapture([
        ...points([40, 100], [190, 100]),
        ...arcVertices({ x: 190, y: 103 }, 3, -Math.PI / 2, Math.PI).slice(1),
        ...points([40, 106]),
    ]);
}

/** A full lap of radius 60 and 30 px past the start: never an erase. */
export function loopCapture(): StrokePoint[] {
    return traceCapture(arcVertices({ x: 300, y: 300 }, 60, 0, 2 * Math.PI + 0.5));
}

/** Out, then a 60 degree return leg that is a corner, not a backtrack: never an erase. */
export function cornerCapture(): StrokePoint[] {
    const radians = (60 * Math.PI) / 180;
    return traceCapture(points([40, 40], [190, 40], [190 - 150 * Math.cos(radians), 40 + 150 * Math.sin(radians)]));
}

/** Out and back to the very start: the retrace keeps the anchor and nothing else. */
export function outAndBackToStart(): StrokePoint[] {
    return traceCapture(points([50, 50], [170, 50], [50, 50]));
}

export const RECORDED_CAPTURES: [string, () => StrokePoint[]][] = [
    ['diagonal out and back', diagonalOutAndBack],
    ['hairpin inside the corridor', hairpinCapture],
    ['loop past its start', loopCapture],
    ['60 degree corner', cornerCapture],
    ['out and back to the start', outAndBackToStart],
];
