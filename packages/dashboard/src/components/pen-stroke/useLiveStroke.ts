import { createRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type Konva from 'konva';
import type { StrokePoint } from '@proc-geo/core';
import { usePenStrokeStore } from '../../stores/usePenStrokeStore';
import type { LiveStrokeSession } from './live-stroke-session';
import { offerLiveSample, openLiveStrokeSession, pruneGhosts, snapshotLiveSettings } from './live-stroke-session';
import { drawLiveStroke, GHOST_POOL_SIZE } from './live-stroke-view';

export interface LiveLayerRefs {
    kept: RefObject<Konva.Line | null>;
    pending: RefObject<Konva.Line | null>;
    liveFit: RefObject<Konva.Line | null>;
    head: RefObject<Konva.Circle | null>;
    ghosts: RefObject<(Konva.Line | null)[]>;
}

export interface LiveStrokeControls {
    begin: (p: StrokePoint) => void;
    offer: (p: StrokePoint) => void;
    end: () => void;
}

/** The live layer's node refs, created once and stable for the component's life. */
export function useLiveLayerRefs(): LiveLayerRefs {
    const [refs] = useState<LiveLayerRefs>(() => ({
        kept: createRef<Konva.Line | null>(),
        pending: createRef<Konva.Line | null>(),
        liveFit: createRef<Konva.Line | null>(),
        head: createRef<Konva.Circle | null>(),
        ghosts: { current: Array.from({ length: GHOST_POOL_SIZE }, () => null) },
    }));
    return refs;
}

/**
 * Owns the stroke being drawn. The session lives in a ref and is painted onto the
 * live layer's Konva nodes from a requestAnimationFrame loop, so a 120 Hz
 * pointermove never renders React and never writes the store; the store hears of
 * the stroke once, at pen-up. The loop runs while the pen is down and then until
 * the last erased-stretch ghost has faded.
 */
export function useLiveStroke(refs: LiveLayerRefs): LiveStrokeControls {
    const sessionRef = useRef<LiveStrokeSession | null>(null);
    const penDownRef = useRef(false);
    const frameRef = useRef(0);

    const startLoop = useCallback(() => {
        if (frameRef.current !== 0) return;
        const tick = () => {
            const session = sessionRef.current;
            if (!session) {
                frameRef.current = 0;
                return;
            }
            const nowMs = performance.now();
            pruneGhosts(session, nowMs);
            drawLiveStroke(session, refs, penDownRef.current, nowMs);
            const running = penDownRef.current || session.ghosts.length > 0;
            frameRef.current = running ? requestAnimationFrame(tick) : 0;
        };
        frameRef.current = requestAnimationFrame(tick);
    }, [refs]);

    useEffect(
        () => () => {
            cancelAnimationFrame(frameRef.current);
            frameRef.current = 0;
        },
        [],
    );

    const begin = useCallback(
        (p: StrokePoint) => {
            const store = usePenStrokeStore.getState();
            sessionRef.current = openLiveStrokeSession(p, snapshotLiveSettings(store), performance.now());
            penDownRef.current = true;
            store.beginStroke();
            startLoop();
        },
        [startLoop],
    );

    const offer = useCallback((p: StrokePoint) => {
        const session = sessionRef.current;
        if (session && penDownRef.current) offerLiveSample(session, p, performance.now());
    }, []);

    const end = useCallback(() => {
        const session = sessionRef.current;
        if (!session || !penDownRef.current) return;
        penDownRef.current = false;
        drawLiveStroke(session, refs, false, performance.now());
        usePenStrokeStore.getState().endStroke(session.capture);
        startLoop();
    }, [refs, startLoop]);

    return useMemo(() => ({ begin, offer, end }), [begin, offer, end]);
}
