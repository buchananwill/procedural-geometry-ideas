/*
 * A CORNER IS REFLEX BY ITS WALLS' TURN, WHATEVER THE WEIGHTS
 * (docs/notes/ISSUE-skeleton-weighted-edge-runs-backwards-in-time.md, mechanism B).
 *
 * A weighted bisector leans with the two wall speeds, so the side of the clockwise wall it points to is not the
 * corner's turn. Outlines are clockwise; a corner is reflex where the outline turns left.
 */
import type {Vector2} from '@proc-geo/core';
import {
    createBisectionInteriorEdge,
    initInteriorEdges,
    makeStraightSkeletonSolverContext,
    setSkeletonLogLevel,
} from '@proc-geo/core';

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

/*
 * THE SQUARE AND L ABOVE PASS UNDER THE DOT TEST TOO (measured by restoring it): their corners are right angles, and no
 * weight leans a bisector past a right angle's wall. The cases below are the ones the dot test gets wrong, each a
 * shape whose corner is sharper or shallower than a right angle.
 */
/** Reflex at vertex 3 only: the outline turns left from (3, 4) to (4, 2) to (6, 1). */
const SHALLOW = points([[0, 0], [0, 4], [3, 4], [4, 2], [6, 1], [6, 0]]);

describe('reflexness between walls of unequal weight, on corners the dot test misreads', () => {
    test.each([
        ['equal', [1, 1, 1, 1, 1, 1]],
        ['a slow wall before the corner', [1, 1, 0.2, 1, 1, 1]],
        ['a fast wall after the corner', [1, 1, 1, 2, 1, 1]],
        ['a very slow wall before the convex corner', [1, 0.1, 1, 1, 1, 1]],
        ['a very slow wall after the reflex corner', [1, 1, 1, 0.1, 1, 1]],
    ])('a shallow outline has its one reflex corner at vertex 3 under %s weights', (_, weights) => {
        expect(reflexCorners(SHALLOW, weights)).toEqual([false, false, false, true, false, false]);
    });

    test('a quadrilateral with a fast wall at vertex 0 has no reflex corner', () => {
        const quadrilateral = points([[0, 0], [0, 2], [4, 2], [4, -3]]);
        expect(reflexCorners(quadrilateral, [5, 1, 1, 1])).toEqual([false, false, false, false]);
    });

    test('a notched outline with a fast wall at vertex 0 has its reflex corner at vertex 0', () => {
        const notched = points([[0, 0], [4, 0], [4, -3], [-4, -3], [-4, 3]]);
        expect(reflexCorners(notched, [5, 1, 1, 1, 1])).toEqual([true, false, false, false, false]);
    });
});

/** The bisector of the corner at `vertex`, with the two quantities the rule weighs. */
function cornerAt(outline: Vector2[], weights: number[], vertex: number) {
    const context = makeStraightSkeletonSolverContext(outline, undefined, weights);
    initInteriorEdges(context);
    const edge = context.getInteriorWithId(outline.length + vertex);
    const clockwise = context.clockwiseParent(edge).basisVector;
    const widdershins = context.widdershinsParent(edge).basisVector;
    const bisector = context.getEdgeWithId(edge.id).basisVector;
    return {
        reflex: context.isReflexEdge(edge),
        cross: widdershins.x * clockwise.y - widdershins.y * clockwise.x,
        dot: clockwise.x * bisector.x + clockwise.y * bisector.y,
        angularResolution: context.angularResolution,
    };
}

/** Three collinear walls but for the middle vertex, which sits `offset` off the line. Reflex there is a left turn. */
const nearlyStraight = (offset: number) => points([[0, 0], [offset, 1], [0, 2], [2, 2], [2, 0]]);
/** A hairpin: the wall out to (8, 2) comes back along itself to (4, 1 + offset). Vertex 1 is its tip. */
const hairpin = (offset: number) => points([[0, 0], [8, 2], [4, 1 + offset], [5, -3], [1, -4]]);

describe('walls parallel to within the angular resolution: the dot test stands', () => {
    const unequal = [1, 2, 1, 1, 1];

    test('a vertex 1e-6 off a straight line, inside the resolution, is not reflex though the walls turn left', () => {
        const corner = cornerAt(nearlyStraight(1e-6), unequal, 1);
        expect(corner.cross).toBeGreaterThan(0);
        expect(Math.abs(corner.cross)).toBeLessThan(corner.angularResolution);
        expect(corner.dot).toBeGreaterThan(0);
        expect(corner.reflex).toBe(false);
    });

    test('a vertex 1e-4 off a straight line, outside the resolution, is reflex by the walls\' left turn', () => {
        const corner = cornerAt(nearlyStraight(1e-4), unequal, 1);
        expect(Math.abs(corner.cross)).toBeGreaterThan(corner.angularResolution);
        expect(corner.dot).toBeGreaterThan(0);
        expect(corner.reflex).toBe(true);
    });

    test('a vertex 1e-4 off a straight line to the right, outside the resolution, is not reflex', () => {
        expect(cornerAt(nearlyStraight(-1e-4), unequal, 1).reflex).toBe(false);
    });

    test('exactly anti-parallel walls of unequal weight: the tip of a hairpin is not reflex', () => {
        const corner = cornerAt(hairpin(0), [1, 2, 3, 1, 1], 1);
        expect(corner.cross).toBe(0);
        expect(corner.dot).toBeGreaterThan(0);
        expect(corner.reflex).toBe(false);
    });

    test('nearly anti-parallel walls of unequal weight, with a left turn inside the resolution: not reflex', () => {
        const corner = cornerAt(hairpin(1e-9), [1, 2, 3, 1, 1], 1);
        expect(corner.cross).toBeGreaterThan(0);
        expect(corner.cross).toBeLessThan(corner.angularResolution);
        expect(corner.dot).toBeGreaterThan(0);
        expect(corner.reflex).toBe(false);
    });
});

/*
 * At equal weights the dot test and the walls' turn can disagree only where the walls are parallel to within the angular
 * resolution, which the resolution gate sends to the dot test whatever the weights. So these cases fail under a rule
 * that reads the turn everywhere, and pass under one that merely drops the unequal-weight gate (measured).
 */
describe('walls of equal weight: the dot test answers, and the walls\' turn is never asked', () => {
    test.each([
        ['one', [1, 1, 1, 1, 1]],
        ['two and a half', [2.5, 2.5, 2.5, 2.5, 2.5]],
    ])('a hairpin whose walls turn left by 1e-9 is not reflex, at weights all %s, though the turn alone says reflex', (_, weights) => {
        const corner = cornerAt(hairpin(1e-9), weights, 1);
        expect(corner.cross).toBeGreaterThan(0);
        expect(corner.dot).toBeGreaterThan(0);
        expect(corner.reflex).toBe(false);
    });

    test('a vertex 1e-6 off a straight line, at equal weights, is reflex by the dot test', () => {
        const corner = cornerAt(nearlyStraight(1e-6), [1, 1, 1, 1, 1], 1);
        expect(corner.dot).toBeLessThan(0);
        expect(corner.reflex).toBe(true);
    });
});

describe('a secondary bisector, born at an event between walls that are not neighbours', () => {
    /** The bisector of walls `clockwise` and `widdershins`, sourced at a node that is not an outline vertex. */
    function secondaryCorner(outline: Vector2[], weights: number[], clockwise: number, widdershins: number) {
        const context = makeStraightSkeletonSolverContext(outline, undefined, weights);
        initInteriorEdges(context);
        const node = context.findOrAddNode({x: 1.234, y: 0.567}, 0);
        const id = createBisectionInteriorEdge(context, clockwise, widdershins, node.id);
        const edge = context.getInteriorWithId(id);
        const cw = context.clockwiseParent(edge).basisVector;
        const ws = context.widdershinsParent(edge).basisVector;
        const bisector = context.getEdgeWithId(id).basisVector;
        return {
            rank: context.edgeRank(id),
            reflex: context.isReflexEdge(edge),
            cross: ws.x * cw.y - ws.y * cw.x,
            dot: cw.x * bisector.x + cw.y * bisector.y,
        };
    }

    test('walls 4 and 2 of the shallow outline, the widdershins one slow: the walls turn right, so not reflex', () => {
        const corner = secondaryCorner(SHALLOW, [1, 1, 0.2, 1, 1, 1], 4, 2);
        expect(corner.rank).toBe('secondary');
        expect(corner.cross).toBeLessThan(0);
        expect(corner.dot).toBeLessThan(0);
        expect(corner.reflex).toBe(false);
    });

    test('walls 3 and 1 of the shallow outline, the clockwise one fast: the walls turn right, so not reflex', () => {
        const corner = secondaryCorner(SHALLOW, [1, 1, 1, 2, 1, 1], 3, 1);
        expect(corner.rank).toBe('secondary');
        expect(corner.cross).toBeLessThan(0);
        expect(corner.dot).toBeLessThan(0);
        expect(corner.reflex).toBe(false);
    });

    test('walls 0 and 2 of the shallow outline: the walls turn left, so reflex', () => {
        const corner = secondaryCorner(SHALLOW, [1, 1, 0.2, 1, 1, 1], 0, 2);
        expect(corner.rank).toBe('secondary');
        expect(corner.cross).toBeGreaterThan(0);
        expect(corner.reflex).toBe(true);
    });
});
