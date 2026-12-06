import { Circle, Layer, Line } from 'react-konva';
import { DRAWING_COLOR, ERASED_COLOR, PENDING_COLOR, STROKE_COLOR } from './pen-stroke-colors';
import type { LiveLayerRefs } from './live-layer-refs';
import { GHOST_POOL_SIZE } from './live-stroke-view';

export interface PenStrokeLiveLayerProps {
    refs: LiveLayerRefs;
}

/** One shared empty array, so a re-render never looks like a change of points and never wipes what the loop drew. */
const NO_POINTS: number[] = [];

/** What the four lines share: empty, hidden, and left for the loop to write. */
const LINE_PROPS = { points: NO_POINTS, strokeWidth: 2, lineCap: 'round', lineJoin: 'round', visible: false } as const;

const GHOST_SLOTS = Array.from({ length: GHOST_POOL_SIZE }, (_, slot) => slot);

/**
 * The stroke while the pen is down. Every node starts hidden and empty: the
 * live-stroke loop writes their points, visibility and opacity directly, so a
 * pointer move never renders this component.
 */
export default function PenStrokeLiveLayer({ refs }: PenStrokeLiveLayerProps) {
    return (
        <Layer listening={false}>
            {GHOST_SLOTS.map((slot) => (
                <Line
                    key={slot}
                    ref={(node) => {
                        refs.ghosts.current[slot] = node;
                    }}
                    stroke={ERASED_COLOR}
                    {...LINE_PROPS}
                />
            ))}
            <Line ref={refs.kept} stroke={DRAWING_COLOR} {...LINE_PROPS} />
            <Line ref={refs.pending} stroke={PENDING_COLOR} {...LINE_PROPS} />
            <Line ref={refs.liveFit} stroke={STROKE_COLOR} {...LINE_PROPS} />
            <Circle ref={refs.head} radius={8} stroke={DRAWING_COLOR} strokeWidth={1.5} visible={false} />
        </Layer>
    );
}
