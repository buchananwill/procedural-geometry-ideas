import type { CaptureGateConfig, StrokePoint } from './types';

/**
 * Mirrors the C++ `FPenStrokeCapture::OfferTick` distance test: the first sample
 * is always admitted, a later one only once it is at least `distance` from the
 * last admitted sample (inclusive). No final sample is force-admitted at pen-up.
 */
export function isAdmitted(
    lastAdmitted: StrokePoint | null,
    sample: StrokePoint,
    config: CaptureGateConfig,
): boolean {
    switch (config.variant) {
        case 'pass-through':
            return true;
        case 'min-distance':
            return (
                lastAdmitted === null ||
                Math.hypot(sample.x - lastAdmitted.x, sample.y - lastAdmitted.y) >= config.distance
            );
        default: {
            const _exhaustive: never = config;
            return _exhaustive;
        }
    }
}

export function gateCapture(capture: StrokePoint[], config: CaptureGateConfig): StrokePoint[] {
    const admitted: StrokePoint[] = [];
    let lastAdmitted: StrokePoint | null = null;
    for (const sample of capture) {
        if (!isAdmitted(lastAdmitted, sample, config)) continue;
        admitted.push(sample);
        lastAdmitted = sample;
    }
    return admitted;
}
