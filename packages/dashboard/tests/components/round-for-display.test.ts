import { roundForDisplay } from '../../src/components/pen-stroke/round-for-display';

describe('roundForDisplay', () => {
    it('keeps the given number of significant digits', () => {
        expect(roundForDisplay(39.86825504898825, 4)).toBe(39.87);
        expect(roundForDisplay(0.00123456, 4)).toBe(0.001235);
        expect(roundForDisplay(-79.7365100979765, 4)).toBe(-79.74);
    });

    it('never rounds away whole-number digits', () => {
        expect(roundForDisplay(1035.7142857142858, 4)).toBe(1036);
        expect(roundForDisplay(10357.142857142857, 4)).toBe(10357);
    });

    it('leaves short, zero and non-finite values as they are', () => {
        expect(roundForDisplay(12.5, 4)).toBe(12.5);
        expect(roundForDisplay(0, 4)).toBe(0);
        expect(roundForDisplay(Infinity, 4)).toBe(Infinity);
    });
});
