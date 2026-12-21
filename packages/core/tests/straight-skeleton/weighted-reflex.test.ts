/*
 * A CORNER IS REFLEX BY ITS WALLS' TURN, WHATEVER THE WEIGHTS
 * (docs/notes/ISSUE-skeleton-weighted-edge-runs-backwards-in-time.md, mechanism B).
 *
 * A weighted bisector leans with the two wall speeds, so the side of the clockwise wall it points to is not the
 * corner's turn. Outlines are clockwise; a corner is reflex where the outline turns left.
 */
import type {Vector2} from '@proc-geo/core';
import {initInteriorEdges, makeStraightSkeletonSolverContext, setSkeletonLogLevel} from '@proc-geo/core';

setSkeletonLogLevel('silent');

/** `isReflexEdge` of the bisector born at each outline vertex, in vertex order. */
function reflexCorners(outline: Vector2[], weights: number[]): boolean[] {
    const context = makeStraightSkeletonSolverContext(outline, undefined, weights);
    initInteriorEdges(context);
    return outline.map((_, vertex) => context.isReflexEdge(context.getInteriorWithId(outline.length + vertex)));
}

const points = (pairs: [number, number][]): Vector2[] => pairs.map(([x, y]) => ({x, y}));

const SQUARE = points([[0, 0], [0, 2], [2, 2], [2, 0]]);
/** Reflex at vertex 3 only. */
const ELL = points([[0, 0], [0, 4], [2, 4], [2, 2], [4, 2], [4, 0]]);

describe('reflexness of a corner between walls of unequal weight', () => {
    test('a convex corner whose bisector leans past its clockwise wall is not reflex', () => {
        const quadrilateral = points([[0, 0], [0, 2], [4, 2], [4, -3]]);
        expect(reflexCorners(quadrilateral, [1, 1, 1, 0.2])).toEqual([false, false, false, false]);
    });

    test('a reflex corner whose bisector leans along its clockwise wall is reflex', () => {
        const notched = points([[0, 0], [4, 0], [4, -3], [-4, -3], [-4, 3]]);
        expect(reflexCorners(notched, [1, 1, 1, 1, 0.2])).toEqual([true, false, false, false, false]);
    });

    test.each([
        ['equal', [1, 1, 1, 1]],
        ['unequal', [1, 0.5, 2, 0.7]],
    ])('a square has no reflex corner under %s weights', (_, weights) => {
        expect(reflexCorners(SQUARE, weights)).toEqual([false, false, false, false]);
    });

    test.each([
        ['equal', [1, 1, 1, 1, 1, 1]],
        ['unequal', [1, 0.5, 2, 0.7, 1.3, 0.9]],
    ])('an L has one reflex corner under %s weights', (_, weights) => {
        expect(reflexCorners(ELL, weights)).toEqual([false, false, false, true, false, false]);
    });
});
