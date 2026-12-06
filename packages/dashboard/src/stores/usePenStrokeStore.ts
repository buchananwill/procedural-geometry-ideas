import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { current } from 'immer';
import type {
    CaptureGateConfig,
    ClosureConfig,
    CornerDetectionConfig,
    FittingConfig,
    RetraceConfig,
    SimplificationConfig,
    SmoothingConfig,
    StrokePipelineResult,
    StrokePoint,
} from '@proc-geo/core';
import {
    CAPTURE_GATE_VARIANT_DEFAULTS,
    DEFAULT_STROKE_PIPELINE_CONFIG,
    RETRACE_VARIANT_DEFAULTS,
    runStrokePipeline,
} from '@proc-geo/core';
import { pipelineConfigOf } from '../components/pen-stroke/pen-stroke-config';
import type { StrokeClipboardSummary, StrokeReductionMode } from '../components/pen-stroke/stroke-clipboard';
import {
    clampVertexBudget,
    DEFAULT_STROKE_REDUCTION_MODE,
    summariseStrokeCopy,
} from '../components/pen-stroke/stroke-clipboard';

export interface PenStrokeStoreState {
    /** The ungated capture of the last stroke, written once at pen-up; the fixture until redrawn. */
    capture: StrokePoint[];
    isDrawing: boolean;
    captureGate: CaptureGateConfig;
    retrace: RetraceConfig;
    smoothing: SmoothingConfig;
    simplification: SimplificationConfig;
    cornerDetection: CornerDetectionConfig;
    fitting: FittingConfig;
    /**
     * Loop closure. The pipeline defaults this to `pass-through`, which makes
     * `result.closed` permanently false and so makes every copied payload an
     * open path the straight skeleton must refuse. It is a store field because
     * the copy control needs it to be reachable from the UI.
     */
    closure: ClosureConfig;
    /**
     * Vertex ceiling applied to the copied payload. Not a pipeline stage — it is
     * applied to the pipeline's output on the way to the clipboard — but it lives
     * here because the canvas overlay and the copy button must budget to the same
     * number, and a number two components both read is a store field.
     */
    vertexBudget: number;
    /**
     * Which vertex-reduction mode the budgeted payload is built with. Like the
     * budget it is applied to the pipeline's output rather than being a pipeline
     * stage, and like the budget it lives here because the canvas overlay and the
     * copy button must agree on it exactly.
     */
    reductionMode: StrokeReductionMode;
    lerpAlpha: number;
    result: StrokePipelineResult | null;
    /**
     * The clipboard payload for the current result at the current budget,
     * computed once here.
     *
     * It is state rather than a per-component `useMemo` because two consumers
     * need it — the copy button writes `text`, the canvas overlay draws
     * `vertices` — and budgeting twice from the same inputs would make "the
     * preview shows exactly what will be exported" a coincidence that holds only
     * while both call sites happen to agree. Recomputed wherever `result` or
     * `vertexBudget` changes, and nowhere else.
     */
    copySummary: StrokeClipboardSummary | null;
    /** View-level toggle for the live smoothing ghost-trail preview; no pipeline recompute. */
    smoothingPreviewEnabled: boolean;
    /** View-level toggle for drawing the budget-clamped polygon over the stroke. Off by default. */
    budgetPreviewEnabled: boolean;
    /** View-level toggle: refit the visible stroke on every admitted sample while drawing. */
    liveFitEnabled: boolean;

    beginStroke: () => void;
    endStroke: (capture: StrokePoint[]) => void;
    clearStroke: () => void;
    setCaptureGate: (config: CaptureGateConfig) => void;
    setRetrace: (config: RetraceConfig) => void;
    setSmoothing: (config: SmoothingConfig) => void;
    setSimplification: (config: SimplificationConfig) => void;
    setCornerDetection: (config: CornerDetectionConfig) => void;
    setFitting: (config: FittingConfig) => void;
    setClosure: (config: ClosureConfig) => void;
    setVertexBudget: (budget: number) => void;
    setReductionMode: (mode: StrokeReductionMode) => void;
    setLerpAlpha: (alpha: number) => void;
    setSmoothingPreviewEnabled: (enabled: boolean) => void;
    setBudgetPreviewEnabled: (enabled: boolean) => void;
    setLiveFitEnabled: (enabled: boolean) => void;
}

/** The clipboard payload for a result; a retrace can leave fewer than two points, which no payload can be built from. */
function copySummaryOf(
    result: StrokePipelineResult | null,
    budget: number,
    mode: StrokeReductionMode,
): StrokeClipboardSummary | null {
    return result && result.raw.length >= 2 ? summariseStrokeCopy(result, budget, mode) : null;
}

/** Re-run the full pipeline from the stored capture (the fixture until re-drawn). */
function rerun(s: PenStrokeStoreState) {
    if (s.isDrawing || s.capture.length < 2) {
        s.result = null;
        s.copySummary = null;
        return;
    }
    const plain = current(s);
    const result = runStrokePipeline(plain.capture, pipelineConfigOf(plain));
    s.result = result;
    s.copySummary = copySummaryOf(result, plain.vertexBudget, plain.reductionMode);
}

/** Pen down or cleared: no capture, no result. */
function resetStroke(s: PenStrokeStoreState, isDrawing: boolean) {
    s.capture = [];
    s.isDrawing = isDrawing;
    s.result = null;
    s.copySummary = null;
}

/**
 * Closure is on by default, at a seam gap a hand can hit without aiming.
 * `distance-threshold` only closes a stroke whose last sample actually returned
 * to its first, so a genuinely open stroke is unaffected.
 */
const DEFAULT_CLOSURE: ClosureConfig = { variant: 'distance-threshold', threshold: 30 };

/**
 * The pen's own default, chosen from playtesting rather than derived: 12-16 is
 * where a drawn region stops feeling over-sampled and starts feeling like the
 * shape you meant, so 16 is the top of that band.
 *
 * Deliberately below core's `DEFAULT_VERTEX_BUDGET` of 64, which answers a
 * different question — the most a caller should ask for before the solve stops
 * feeling instant (~0.7 s at 64, against ~2 ms at 16). That is a ceiling; this
 * is a starting point.
 */
const PEN_DEFAULT_VERTEX_BUDGET = 16;

export const usePenStrokeStore = create<PenStrokeStoreState>()(
    immer((set) => ({
        capture: [],
        isDrawing: false,
        captureGate: CAPTURE_GATE_VARIANT_DEFAULTS['min-distance'],
        retrace: RETRACE_VARIANT_DEFAULTS['corridor'],
        smoothing: DEFAULT_STROKE_PIPELINE_CONFIG.smoothing,
        simplification: DEFAULT_STROKE_PIPELINE_CONFIG.simplification,
        cornerDetection: DEFAULT_STROKE_PIPELINE_CONFIG.cornerDetection,
        fitting: DEFAULT_STROKE_PIPELINE_CONFIG.fitting,
        closure: DEFAULT_CLOSURE,
        vertexBudget: PEN_DEFAULT_VERTEX_BUDGET,
        reductionMode: DEFAULT_STROKE_REDUCTION_MODE,
        lerpAlpha: 1,
        result: null,
        copySummary: null,
        smoothingPreviewEnabled: false,
        budgetPreviewEnabled: false,
        liveFitEnabled: false,

        // Drawing never writes the store: the live session holds the samples and
        // hands the whole capture over once, at pen-up.
        beginStroke: () => set((s) => resetStroke(s, true)),

        endStroke: (capture) =>
            set((s) => {
                if (!s.isDrawing) return;
                s.capture = capture;
                s.isDrawing = false;
                rerun(s);
            }),

        clearStroke: () => set((s) => resetStroke(s, false)),

        setCaptureGate: (config) =>
            set((s) => {
                s.captureGate = config;
                rerun(s);
            }),

        setRetrace: (config) =>
            set((s) => {
                s.retrace =
                    config.variant === 'corridor' && config.exitRadius < config.captureRadius
                        ? { ...config, exitRadius: config.captureRadius }
                        : config;
                rerun(s);
            }),

        setSmoothing: (config) =>
            set((s) => {
                s.smoothing = config;
                rerun(s);
            }),

        setSimplification: (config) =>
            set((s) => {
                s.simplification = config;
                rerun(s);
            }),

        setCornerDetection: (config) =>
            set((s) => {
                s.cornerDetection = config;
                rerun(s);
            }),

        setFitting: (config) =>
            set((s) => {
                s.fitting = config;
                rerun(s);
            }),

        setClosure: (config) =>
            set((s) => {
                s.closure = config;
                rerun(s);
            }),

        setVertexBudget: (budget) =>
            set((s) => {
                const clamped = clampVertexBudget(budget);
                if (clamped === s.vertexBudget) return;
                s.vertexBudget = clamped;
                // Only the budgeting is redone: the budget is applied to the
                // pipeline's output, so nothing upstream of it can have changed.
                const plain = current(s);
                s.copySummary = copySummaryOf(plain.result, clamped, plain.reductionMode);
            }),

        setReductionMode: (mode) =>
            set((s) => {
                if (mode === s.reductionMode) return;
                s.reductionMode = mode;
                // Same reasoning as the budget: the mode reduces the pipeline's
                // output, so only the summary is rebuilt — and rebuilding it here,
                // once, is what keeps the canvas preview and the clipboard the
                // same vertices rather than two reductions that happen to agree.
                const plain = current(s);
                s.copySummary = copySummaryOf(plain.result, plain.vertexBudget, mode);
            }),

        setLerpAlpha: (alpha) =>
            set((s) => {
                s.lerpAlpha = alpha;
            }),

        setSmoothingPreviewEnabled: (enabled) =>
            set((s) => {
                s.smoothingPreviewEnabled = enabled;
            }),

        setBudgetPreviewEnabled: (enabled) =>
            set((s) => {
                s.budgetPreviewEnabled = enabled;
            }),

        setLiveFitEnabled: (enabled) =>
            set((s) => {
                s.liveFitEnabled = enabled;
            }),
    }))
);
