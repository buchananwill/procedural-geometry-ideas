import type Konva from 'konva';
import type { RetracePhase, Vector2 } from '@proc-geo/core';
import { DRAWING_COLOR, ERASED_COLOR, PENDING_COLOR } from './pen-stroke-colors';
import type { LiveStrokeSession, RetraceGhost } from './live-stroke-session';
import { GHOST_LIFETIME_MS } from './live-stroke-session';
import type { LiveLayerRefs } from './live-layer-refs';
import { flattenPoints } from './flatten-points';

/** Ghost lines the live layer owns; the newest this many ghosts are shown. */
export const GHOST_POOL_SIZE = 12;

const GHOST_PEAK_OPACITY = 0.8;
const KEPT_DIMMED_OPACITY = 0.35;

const HEAD_RING_COLOR: Record<RetracePhase, string> = {
    drawing: DRAWING_COLOR,
    pending: PENDING_COLOR,
    engaged: ERASED_COLOR,
};

function setLine(line: Konva.Line | null, points: Vector2[], visible: boolean, opacity = 1): void {
    if (!line) return;
    line.visible(visible);
    if (!visible) return;
    line.points(flattenPoints(points));
    line.opacity(opacity);
}

function drawHead(head: Konva.Circle | null, session: LiveStrokeSession, penDown: boolean): void {
    if (!head) return;
    const { retrace } = session.settings;
    if (!penDown || retrace.variant !== 'corridor') {
        head.visible(false);
        return;
    }
    const { phase } = session.retrace;
    head.visible(true);
    head.position({ x: session.head.x, y: session.head.y });
    head.radius(phase === 'engaged' ? retrace.exitRadius : retrace.captureRadius);
    head.stroke(HEAD_RING_COLOR[phase]);
}

function drawGhosts(lines: (Konva.Line | null)[], session: LiveStrokeSession, nowMs: number): void {
    const recent = session.ghosts.slice(-GHOST_POOL_SIZE);
    lines.forEach((line, i) => {
        const ghost: RetraceGhost | undefined = recent[i];
        const age = ghost ? nowMs - ghost.bornMs : 0;
        const fade = Math.max(0, 1 - age / GHOST_LIFETIME_MS);
        setLine(line, ghost ? ghost.points : [], Boolean(ghost), GHOST_PEAK_OPACITY * fade);
    });
}

/**
 * Writes the session onto the live layer's Konva nodes. With the pen up only the
 * fading ghosts remain: the canvas draws the batch result in place of the rest.
 */
export function drawLiveStroke(
    session: LiveStrokeSession,
    refs: LiveLayerRefs,
    penDown: boolean,
    nowMs: number,
): void {
    const { kept, pending } = session.retrace;
    const fit = penDown && session.settings.liveFit ? session.liveFit : null;
    setLine(refs.kept.current, kept, penDown, fit ? KEPT_DIMMED_OPACITY : 1);
    setLine(refs.pending.current, [kept[kept.length - 1], ...pending], penDown && pending.length > 0);
    setLine(refs.liveFit.current, fit ? fit.correspondence : [], fit !== null);
    drawHead(refs.head.current, session, penDown);
    drawGhosts(refs.ghosts.current, session, nowMs);
    refs.head.current?.getLayer()?.batchDraw();
}
