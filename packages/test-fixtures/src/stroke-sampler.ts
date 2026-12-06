import type { StrokePoint, Vector2 } from '@proc-geo/core';

export interface StrokeSampler {
    /** Samples along a polyline: one every `spacing` of arc length on each segment, restarting at each vertex, and every vertex. */
    trace: (vertices: Vector2[]) => StrokePoint[];
    /** Vertices along a circular arc, ends included, a chord of at most `spacing` apart. */
    arc: (center: Vector2, radius: number, startRad: number, sweepRad: number) => Vector2[];
}

/** Thrown by the stroke sampler for an input that has no sampling: a non-positive spacing, a negative or non-finite interval, a zero radius or sweep, no vertices. */
export class StrokeSamplerInputError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'StrokeSamplerInputError';
    }
}

function requirePositiveFinite(value: number, name: string): void {
    if (!(Number.isFinite(value) && value > 0)) {
        throw new StrokeSamplerInputError(`${name} must be a positive finite number, got ${value}`);
    }
}

function requireNonNegativeFinite(value: number, name: string): void {
    if (!(Number.isFinite(value) && value >= 0)) {
        throw new StrokeSamplerInputError(`${name} must be a non-negative finite number, got ${value}`);
    }
}

/** A sampler at a pointer's cadence: `spacing` px of arc length between samples, `intervalMs` apart in time. */
export function createStrokeSampler(spacing: number, intervalMs: number): StrokeSampler {
    requirePositiveFinite(spacing, 'spacing');
    requireNonNegativeFinite(intervalMs, 'intervalMs');
    return {
        trace(vertices) {
            if (vertices.length === 0) throw new StrokeSamplerInputError('trace needs at least one vertex');
            const out: StrokePoint[] = [];
            const push = (x: number, y: number) => out.push({ x, y, t: out.length * intervalMs });
            push(vertices[0].x, vertices[0].y);
            for (let i = 1; i < vertices.length; i++) {
                const a = vertices[i - 1];
                const b = vertices[i];
                const length = Math.hypot(b.x - a.x, b.y - a.y);
                const ux = (b.x - a.x) / length;
                const uy = (b.y - a.y) / length;
                for (let k = 1; k * spacing < length; k++) push(a.x + ux * k * spacing, a.y + uy * k * spacing);
                push(b.x, b.y);
            }
            return out;
        },
        arc(center, radius, startRad, sweepRad) {
            requirePositiveFinite(radius, 'radius');
            if (!(Number.isFinite(sweepRad) && sweepRad !== 0)) {
                throw new StrokeSamplerInputError(`sweepRad must be a non-zero finite number, got ${sweepRad}`);
            }
            const count = Math.ceil((Math.abs(sweepRad) * radius) / spacing);
            return Array.from({ length: count + 1 }, (_, i) => {
                const angle = startRad + (sweepRad * i) / count;
                return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) };
            });
        },
    };
}

export function polyline(...coords: [number, number][]): Vector2[] {
    return coords.map(([x, y]) => ({ x, y }));
}
