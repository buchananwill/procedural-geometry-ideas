import type { StrokePoint } from '@proc-geo/core';
import { createStrokeSampler, polyline } from '@proc-geo/test-fixtures';

/** Pointer-event spacing and cadence: a sample every 1.5 px of arc length, 8 ms apart. */
const { trace: traceCapture, arc: arcVertices } = createStrokeSampler(1.5, 8);

/** Out along a diagonal, then straight back over the last half of it: one erase. */
export function diagonalOutAndBack(): StrokePoint[] {
    return traceCapture(polyline([40, 40], [240, 140], [140, 90]));
}

/** Out, a tight turn, and back 6 px alongside: inside the corridor, so one erase. */
export function hairpinCapture(): StrokePoint[] {
    return traceCapture([
        ...polyline([40, 100], [190, 100]),
        ...arcVertices({ x: 190, y: 103 }, 3, -Math.PI / 2, Math.PI).slice(1),
        ...polyline([40, 106]),
    ]);
}

/** A full lap of radius 60 and 30 px past the start: never an erase. */
export function loopCapture(): StrokePoint[] {
    return traceCapture(arcVertices({ x: 300, y: 300 }, 60, 0, 2 * Math.PI + 0.5));
}

/** Out, then a 60 degree return leg that is a corner, not a backtrack: never an erase. */
export function cornerCapture(): StrokePoint[] {
    const radians = (60 * Math.PI) / 180;
    return traceCapture(polyline([40, 40], [190, 40], [190 - 150 * Math.cos(radians), 40 + 150 * Math.sin(radians)]));
}

/** Out and back to the very start: the retrace keeps the anchor and nothing else. */
export function outAndBackToStart(): StrokePoint[] {
    return traceCapture(polyline([50, 50], [170, 50], [50, 50]));
}

export const RECORDED_CAPTURES: [string, () => StrokePoint[]][] = [
    ['diagonal out and back', diagonalOutAndBack],
    ['hairpin inside the corridor', hairpinCapture],
    ['loop past its start', loopCapture],
    ['60 degree corner', cornerCapture],
    ['out and back to the start', outAndBackToStart],
];
