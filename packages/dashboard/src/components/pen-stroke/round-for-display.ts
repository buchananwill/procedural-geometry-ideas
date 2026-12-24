/**
 * `value` to `digits` significant digits, for showing a computed number in a small box: 39.868255 is 39.87.
 *
 * Whole-number digits are never rounded away, however many there are: at four digits 10357.14 is 10357, not 10360.
 */
export function roundForDisplay(value: number, digits: number): number {
    if (value === 0 || !Number.isFinite(value)) return value;
    const wholeDigits = Math.floor(Math.log10(Math.abs(value))) + 1;
    const decimals = Math.min(Math.max(digits - wholeDigits, 0), 20);
    return Number(value.toFixed(decimals));
}
