import type { StrokePipelineConfig } from '@proc-geo/core';
import type { PenStrokeStoreState } from '../../stores/usePenStrokeStore';

/** The store fields that make up a pipeline run. */
export type PipelineSettingsSource = Pick<
    PenStrokeStoreState,
    'captureGate' | 'retrace' | 'smoothing' | 'simplification' | 'cornerDetection' | 'fitting' | 'closure'
>;

/** The one place the store's stage settings become a `StrokePipelineConfig`, for the batch run and the live fit alike. */
export function pipelineConfigOf(source: PipelineSettingsSource): StrokePipelineConfig {
    return {
        captureGate: source.captureGate,
        retrace: source.retrace,
        smoothing: source.smoothing,
        simplification: source.simplification,
        cornerDetection: source.cornerDetection,
        fitting: source.fitting,
        closure: source.closure,
    };
}
