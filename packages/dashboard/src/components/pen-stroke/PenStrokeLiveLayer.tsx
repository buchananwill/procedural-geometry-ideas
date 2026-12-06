import { Circle, Layer, Line } from 'react-konva';
import { DRAWING_COLOR, ERASED_COLOR, PENDING_COLOR, STROKE_COLOR } from './pen-stroke-colors';
import type { LiveLayerRefs } from './useLiveStroke';
import { GHOST_POOL_SIZE } from './live-stroke-view';

export interface PenStrokeLiveLayerProps {
    refs: LiveLayerRefs;
}

/** One shared empty array, so a re-render never looks like a change of points and never wipes what the loop drew. */
const NO_POINTS: number[] = [];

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
                    points={NO_POINTS}
                    stroke={ERASED_COLOR}
                    strokeWidth={2}
                    lineCap="round"
                    lineJoin="round"
                    visible={false}
                />
            ))}
            <Line ref={refs.kept} points={NO_POINTS} stroke={DRAWING_COLOR} strokeWidth={2} lineCap="round" lineJoin="round" visible={false} />
            <Line ref={refs.pending} points={NO_POINTS} stroke={PENDING_COLOR} strokeWidth={2} lineCap="round" lineJoin="round" visible={false} />
            <Line ref={refs.liveFit} points={NO_POINTS} stroke={STROKE_COLOR} strokeWidth={2} lineCap="round" lineJoin="round" visible={false} />
            <Circle ref={refs.head} radius={8} stroke={DRAWING_COLOR} strokeWidth={1.5} visible={false} />
        </Layer>
    );
}
