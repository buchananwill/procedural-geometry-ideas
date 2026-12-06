import { StrokeSamplerInputError, createStrokeSampler, polyline } from '@proc-geo/test-fixtures';

const ORIGIN = { x: 0, y: 0 };

describe('the stroke sampler refuses an input that has no sampling', () => {
    it.each([0, -3, Number.NaN, Number.POSITIVE_INFINITY])('refuses a spacing of %d', (spacing) => {
        expect(() => createStrokeSampler(spacing, 16)).toThrow(StrokeSamplerInputError);
    });

    it.each([-16, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
        'refuses an interval of %d ms',
        (intervalMs) => {
            expect(() => createStrokeSampler(3, intervalMs)).toThrow(StrokeSamplerInputError);
        },
    );

    it('accepts a zero interval, giving every sample the time zero', () => {
        const { trace } = createStrokeSampler(3, 0);
        expect(trace(polyline([0, 0], [7, 0])).map((p) => p.t)).toEqual([0, 0, 0, 0]);
    });

    it('refuses to trace an empty vertex list', () => {
        const { trace } = createStrokeSampler(3, 16);
        expect(() => trace([])).toThrow(StrokeSamplerInputError);
    });

    it.each([0, -5, Number.NaN])('refuses an arc of radius %d', (radius) => {
        const { arc } = createStrokeSampler(3, 16);
        expect(() => arc(ORIGIN, radius, 0, Math.PI)).toThrow(StrokeSamplerInputError);
    });

    it.each([0, Number.NaN, Number.POSITIVE_INFINITY])('refuses an arc of sweep %d', (sweep) => {
        const { arc } = createStrokeSampler(3, 16);
        expect(() => arc(ORIGIN, 10, 0, sweep)).toThrow(StrokeSamplerInputError);
    });
});

describe('the stroke sampler on valid input', () => {
    it('traces a single vertex to one sample', () => {
        const { trace } = createStrokeSampler(3, 16);
        expect(trace(polyline([4, 5]))).toEqual([{ x: 4, y: 5, t: 0 }]);
    });

    it('samples a segment every spacing, ending on the vertex', () => {
        const { trace } = createStrokeSampler(3, 16);
        expect(trace(polyline([0, 0], [7, 0])).map((p) => p.x)).toEqual([0, 3, 6, 7]);
    });

    it('runs an arc from its start angle through its sweep, ends included', () => {
        const { arc } = createStrokeSampler(3, 16);
        const vertices = arc(ORIGIN, 10, 0, Math.PI);
        expect(vertices[0].x).toBeCloseTo(10, 9);
        expect(vertices[vertices.length - 1].x).toBeCloseTo(-10, 9);
        expect(vertices[vertices.length - 1].y).toBeCloseTo(0, 9);
    });
});
