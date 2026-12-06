import type {
    CaptureGateConfig,
    RetraceConfig,
    RetraceState,
    RetraceStepResult,
    StrokePipelineConfig,
    StrokePipelineResult,
    StrokePoint,
    Vector2,
} from '@proc-geo/core';
import {
    CAPTURE_GATE_VARIANT_DEFAULTS,
    RETRACE_VARIANT_DEFAULTS,
    createRetraceState,
    isAdmitted,
    positionOf,
    runStrokePipeline,
    stepRetrace,
} from '@proc-geo/core';
import type { PenStrokeStoreState } from '../../stores/usePenStrokeStore';
import type { PipelineSettingsSource } from './pen-stroke-config';
import { pipelineConfigOf } from './pen-stroke-config';

/** A ghost is shown this long, fading linearly, then pruned. */
export const GHOST_LIFETIME_MS = 500;

export interface LiveStrokeSettings {
    captureGate: CaptureGateConfig;
    retrace: RetraceConfig;
    pipeline: StrokePipelineConfig; // the store's stage configs with captureGate and retrace pass-through
    liveFit: boolean;
}

export interface RetraceGhost {
    points: Vector2[];
    bornMs: number;
}

export interface LiveStrokeSession {
    settings: LiveStrokeSettings;
    capture: StrokePoint[]; // every offered sample, ungated
    lastAdmitted: StrokePoint | null;
    head: StrokePoint; // the latest offered sample
    retrace: RetraceState;
    ghosts: RetraceGhost[];
    liveFit: StrokePipelineResult | null;
}

export type LiveSettingsSource = PipelineSettingsSource & Pick<PenStrokeStoreState, 'liveFitEnabled'>;

/** What a stroke reads from the store, taken once at pen-down. */
export function snapshotLiveSettings(source: LiveSettingsSource): LiveStrokeSettings {
    return {
        captureGate: source.captureGate,
        retrace: source.retrace,
        pipeline: {
            ...pipelineConfigOf(source),
            captureGate: CAPTURE_GATE_VARIANT_DEFAULTS['pass-through'],
            retrace: RETRACE_VARIANT_DEFAULTS['pass-through'],
        },
        liveFit: source.liveFitEnabled,
    };
}

export function liveVisiblePoints(session: LiveStrokeSession): StrokePoint[] {
    return [...session.retrace.kept, ...session.retrace.pending];
}

/** The erased stretch, joined to the stroke by the new kept end. */
function addGhost(session: LiveStrokeSession, step: RetraceStepResult, nowMs: number): void {
    const erased = [...step.removed, ...step.droppedPending];
    if (erased.length === 0) return;
    const { kept } = session.retrace;
    const points = [kept[kept.length - 1], ...erased].map(positionOf);
    session.ghosts.push({ points, bornMs: nowMs });
}

function refitLive(session: LiveStrokeSession): void {
    const visible = liveVisiblePoints(session);
    session.liveFit = visible.length >= 2 ? runStrokePipeline(visible, session.settings.pipeline) : null;
}

export function offerLiveSample(session: LiveStrokeSession, sample: StrokePoint, nowMs: number): void {
    session.capture.push(sample);
    session.head = sample;
    if (!isAdmitted(session.lastAdmitted, sample, session.settings.captureGate)) return;
    session.lastAdmitted = sample;
    addGhost(session, stepRetrace(session.retrace, sample, session.settings.retrace), nowMs);
    if (session.settings.liveFit) refitLive(session);
}

export function openLiveStrokeSession(
    first: StrokePoint,
    settings: LiveStrokeSettings,
    nowMs: number,
): LiveStrokeSession {
    const session: LiveStrokeSession = {
        settings,
        capture: [],
        lastAdmitted: null,
        head: first,
        retrace: createRetraceState(),
        ghosts: [],
        liveFit: null,
    };
    offerLiveSample(session, first, nowMs);
    return session;
}

export function pruneGhosts(session: LiveStrokeSession, nowMs: number): void {
    session.ghosts = session.ghosts.filter((ghost) => nowMs - ghost.bornMs <= GHOST_LIFETIME_MS);
}
