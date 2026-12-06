import { Select, Stack, Switch, Text } from '@mantine/core';
import { CAPTURE_GATE_VARIANT_DEFAULTS, RETRACE_VARIANT_DEFAULTS } from '@proc-geo/core';
import type { CorridorRetraceConfig } from '@proc-geo/core';
import { usePenStrokeStore } from '../../stores/usePenStrokeStore';
import SliderNumberInput from './SliderNumberInput';

interface CorridorFieldSpec {
    key: Exclude<keyof CorridorRetraceConfig, 'variant'>;
    label: string;
    min: number;
    max: number;
    step: number;
}

/** The corridor's sliders; the exit radius never goes below the capture radius. */
function corridorFields(config: CorridorRetraceConfig): CorridorFieldSpec[] {
    return [
        { key: 'captureRadius', label: 'Capture radius (px)', min: 2, max: 32, step: 1 },
        { key: 'exitRadius', label: 'Exit radius (px)', min: config.captureRadius, max: 48, step: 1 },
        { key: 'engageDistance', label: 'Engage distance (px)', min: 4, max: 64, step: 1 },
        { key: 'searchWindow', label: 'Search window (px)', min: 16, max: 256, step: 4 },
        { key: 'maxAngleDeg', label: 'Max angle (deg)', min: 10, max: 80, step: 5 },
        { key: 'motionChord', label: 'Motion chord (px)', min: 1, max: 24, step: 0.5 },
    ];
}

function findVariant<TConfig extends { variant: string }>(
    defaults: Record<string, TConfig>,
    variant: string | null,
): TConfig | undefined {
    return Object.values(defaults).find((config) => config.variant === variant);
}

/**
 * The pipeline panel's first section: the capture gate and the erase-on-backtrack
 * stage that run ahead of smoothing, the live-fit switch, and what the last
 * stroke cost. Every setting reruns the pipeline from the stored capture, so a
 * stroke is tuned by replaying it.
 */
export default function PenStrokeRetraceSection() {
    const captureGate = usePenStrokeStore((s) => s.captureGate);
    const retrace = usePenStrokeStore((s) => s.retrace);
    const liveFitEnabled = usePenStrokeStore((s) => s.liveFitEnabled);
    const result = usePenStrokeStore((s) => s.result);
    const captureCount = usePenStrokeStore((s) => s.capture.length);
    const setCaptureGate = usePenStrokeStore((s) => s.setCaptureGate);
    const setRetrace = usePenStrokeStore((s) => s.setRetrace);
    const setLiveFitEnabled = usePenStrokeStore((s) => s.setLiveFitEnabled);

    return (
        <Stack gap="xs">
            <Select
                size="xs"
                label="Capture gate"
                data={[
                    { value: 'pass-through', label: 'Pass-through' },
                    { value: 'min-distance', label: 'Min distance' },
                ]}
                value={captureGate.variant}
                allowDeselect={false}
                onChange={(v) => {
                    const next = findVariant(CAPTURE_GATE_VARIANT_DEFAULTS, v);
                    if (next) setCaptureGate(next);
                }}
            />
            {captureGate.variant === 'min-distance' && (
                <SliderNumberInput
                    label="Gate distance (px)"
                    value={captureGate.distance}
                    min={0.5}
                    max={12}
                    step={0.5}
                    onChange={(distance) => setCaptureGate({ variant: 'min-distance', distance })}
                />
            )}
            <Select
                size="xs"
                label="Retrace"
                data={[
                    { value: 'pass-through', label: 'Pass-through' },
                    { value: 'corridor', label: 'Corridor' },
                ]}
                value={retrace.variant}
                allowDeselect={false}
                onChange={(v) => {
                    const next = findVariant(RETRACE_VARIANT_DEFAULTS, v);
                    if (next) setRetrace(next);
                }}
            />
            {retrace.variant === 'corridor' &&
                corridorFields(retrace).map((field) => (
                    <SliderNumberInput
                        key={field.key}
                        label={field.label}
                        value={retrace[field.key]}
                        min={field.min}
                        max={field.max}
                        step={field.step}
                        onChange={(value) => setRetrace({ ...retrace, [field.key]: value })}
                    />
                ))}
            <Switch
                size="xs"
                label="Live fit while drawing"
                description="Refit the visible stroke on every admitted sample, as the C++ pen does"
                checked={liveFitEnabled}
                onChange={(e) => setLiveFitEnabled(e.currentTarget.checked)}
            />
            {result && (
                <Text size="xs" c="dimmed">
                    {captureCount} captured {'→'} {result.retrace.admittedCount} admitted {'→'} {result.raw.length}{' '}
                    kept · {result.retrace.eraseEvents} erase events, {result.retrace.erasedSamples} samples erased
                </Text>
            )}
        </Stack>
    );
}
