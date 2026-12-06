import { gateCapture, isAdmitted } from '@proc-geo/core';
import type { CaptureGateConfig, StrokePoint } from '@proc-geo/core';

const GATE: CaptureGateConfig = { variant: 'min-distance', distance: 3 };

function at(x: number, y = 0, t = 0): StrokePoint {
    return { x, y, t };
}

describe('isAdmitted', () => {
    it('admits the first sample, whatever the gate distance', () => {
        expect(isAdmitted(null, at(0), GATE)).toBe(true);
    });

    it('admits a sample at exactly the gate distance, the bound being inclusive', () => {
        expect(isAdmitted(at(0), at(3), GATE)).toBe(true);
        expect(isAdmitted(at(0), at(0, 3), GATE)).toBe(true);
    });

    it('refuses a sample below the gate distance', () => {
        expect(isAdmitted(at(0), at(2.99), GATE)).toBe(false);
        expect(isAdmitted(at(0), at(0), GATE)).toBe(false);
    });

    it('measures the straight-line distance, not an axis distance', () => {
        expect(isAdmitted(at(0), at(2.2, 2.2), GATE)).toBe(true);
        expect(isAdmitted(at(0), at(2, 2), GATE)).toBe(false);
    });

    it('admits every sample under pass-through', () => {
        const passThrough: CaptureGateConfig = { variant: 'pass-through' };
        expect(isAdmitted(at(0), at(0), passThrough)).toBe(true);
        expect(isAdmitted(null, at(0), passThrough)).toBe(true);
    });
});

describe('gateCapture', () => {
    it('returns nothing for an empty capture', () => {
        expect(gateCapture([], GATE)).toEqual([]);
    });

    it('admits samples no closer than the gate distance to their predecessor on a 0.5 px dense line', () => {
        const dense = Array.from({ length: 121 }, (_, i) => at(i * 0.5, 0, i * 4));
        const admitted = gateCapture(dense, GATE);
        expect(admitted[0]).toBe(dense[0]);
        expect(admitted.length).toBeGreaterThan(10);
        admitted.slice(1).forEach((sample, i) => {
            expect(sample.x - admitted[i].x).toBeGreaterThanOrEqual(3);
        });
        expect(admitted.map((p) => p.x)).toEqual(Array.from({ length: 21 }, (_, i) => i * 3));
    });

    it('measures each sample from the last admitted sample, not from its raw predecessor', () => {
        const capture = [at(0), at(2), at(4), at(5), at(7)];
        expect(gateCapture(capture, GATE).map((p) => p.x)).toEqual([0, 4, 7]);
    });

    it('never force-admits a final sample at pen-up', () => {
        const capture = [at(0), at(3), at(4)];
        expect(gateCapture(capture, GATE).map((p) => p.x)).toEqual([0, 3]);
    });

    it('returns the admitted sample objects themselves, in order, in a new array', () => {
        const capture = [at(0), at(5), at(10)];
        const admitted = gateCapture(capture, GATE);
        expect(admitted).not.toBe(capture);
        admitted.forEach((sample, i) => expect(sample).toBe(capture[i]));
    });
});
