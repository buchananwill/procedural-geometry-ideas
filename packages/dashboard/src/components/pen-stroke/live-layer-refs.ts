import type { RefObject } from 'react';
import type Konva from 'konva';

/** The live layer's Konva nodes, which the view writes and the layer component mounts. */
export interface LiveLayerRefs {
    kept: RefObject<Konva.Line | null>;
    pending: RefObject<Konva.Line | null>;
    liveFit: RefObject<Konva.Line | null>;
    head: RefObject<Konva.Circle | null>;
    ghosts: RefObject<(Konva.Line | null)[]>;
}
