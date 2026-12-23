import {
    Arrival,
    CollisionCache,
    EdgeRank,
    InteriorEdge, IntersectionType,
    PolygonEdge, PolygonNode,
    RayProjection,
    SkeletonDirection,
    SkeletonLoop,
    StraightSkeletonSolverContext,
    Vector2,
    WavefrontSegment
} from "./types";
import {makeWavefront, wavefrontSegmentsOf} from "./wavefront-links";
import {currentStepMembers} from "./step-scope";
import {activeWavefrontProbe} from "./wavefront-check";
import {addInEdges, initBoundingPolygon} from "./graph-helpers";
import {
    addVectors,
    crossProduct,
    dotProduct,
    makeRay,
    negateVector,
    projectFromPerpendicular,
    scaleVector,
    sineIsBelow,
    vectorsAreEqual
} from "./core-functions";
import {intersectRays} from "./intersection-edges";
import {birthArrivalOf, compareArrivals, timeOf} from "./collision-helpers";
import {complexLog, splitLog} from "./logger";
import {SKELETON_NOISE_FLOOR} from "./canonicalisation";
import {
    angularResolution,
    ARITHMETIC_SAME_POINT_BOX,
    coaxialityFloor,
    HELD_SIMULTANEITY_WINDOW,
    simultaneityWindow,
} from "./constants";

/**
 * `perceptualFloor` is the client's floor for this solve, in the unit space `nodes` are given in. It
 * defaults to the library floor so the many test call sites that build a context directly get the
 * standing behaviour; every production entry point passes the resolved option explicitly.
 *
 * `weights` is the per-exterior-edge wavefront speed, parallel to `nodes` (W-spec W1). Omitted means
 * all ones, which is bit-identical to the unweighted solver by construction — every weighted site
 * multiplies or divides by exactly `1.0` (W-spec W36).
 *
 * `loops` is the loop table, handed to `initBoundingPolygon` as it stands (skeleton loops-input spec, decision
 * 10). Omitted means one loop of all the nodes, so a direct caller gets a single-loop context.
 */
export function makeStraightSkeletonSolverContext(
    nodes: Vector2[],
    perceptualFloor: number = SKELETON_NOISE_FLOOR,
    weights?: readonly number[],
    loops?: readonly SkeletonLoop[],
): StraightSkeletonSolverContext {
    const graph = initBoundingPolygon(nodes, weights, loops);
    const acceptedEdges = nodes.map(() => false);
    // DERIVED ONCE, HERE (spec A9/A10). Every coaxiality site in the solve spends this one number,
    // so two sites cannot answer "are these two sources on one line?" differently.
    const coaxialLane = coaxialityFloor(perceptualFloor);
    // DERIVED ONCE, HERE, AND FOR THE SAME REASON (spec A8): the one angular bar of the solve. Every
    // angular predicate reads this field; none recomputes the square root.
    const angularBar = angularResolution(perceptualFloor);
    // DERIVED ONCE, HERE (C8 spec T5, T12 as amended): the CAP of the simultaneity window, carried on
    // the context for the "are these two arrivals one moment?" sites (S22–S28). CARRIED, UNSPENT: the
    // sites read `HELD_SIMULTANEITY_WINDOW`, held by measured T37 STOPs (see constants.ts).
    const window = simultaneityWindow(perceptualFloor);
    // THE NODES' POSITION ERROR BUDGETS (journal-5 decision 167, part (iii) of the complete model),
    // parallel to `graph.nodes`: a boundary vertex is a stored input double, exact by definition.
    const positionUncertainties: number[] = graph.nodes.map(() => 0);

    /**
     * The wavefront speed of an exterior edge (W-spec W1).
     *
     * REFUSES AN INTERIOR EDGE ID rather than reading past the end of the array and returning
     * `undefined`, which would silently make every product `NaN`. A bisector has no speed of its own;
     * it is priced against its parents'.
     */
    function weightOf(exteriorEdgeId: number): number {
        const weight = graph.exteriorWeights[exteriorEdgeId];
        if (weight === undefined) {
            throw new Error(
                `Edge ${exteriorEdgeId} is not an exterior edge of this polygon `
                + `(${graph.numExteriorNodes} exterior edges); only exterior edges carry a weight.`);
        }
        return weight;
    }

    function edgeRank(edgeId: number): EdgeRank {
        if (edgeId < graph.numExteriorNodes) {
            return 'exterior';
        }
        const edge = graph.edges[edgeId];

        if (edge.source < graph.numExteriorNodes) {
            return 'primary';
        }

        return 'secondary'
    }

    function accept(edgeId: number) {
        acceptedEdges[edgeId] = true;
    }

    function acceptAll(edges: number[]) {
        edges.forEach(accept)
    }

    function getEdgeWithId(id: number): PolygonEdge {
        return graph.edges[id];
    }

    function getInteriorWithId(id: number): InteriorEdge {
        return graph.interiorEdges[id - graph.numExteriorNodes];
    }

    function clockwiseParent(edge: InteriorEdge): PolygonEdge {
        return graph.edges[edge.clockwiseExteriorEdgeIndex]
    }

    function widdershinsParent(edge: InteriorEdge): PolygonEdge {
        return graph.edges[edge.widdershinsExteriorEdgeIndex];
    }

    /**
     * Is the wavefront vertex on `edge` reflex?
     *
     * Between walls of UNEQUAL weight the bisector leans with the two speeds, so the side of the clockwise wall it
     * points to says nothing about the corner: the walls' own turn answers, a left turn (from the widdershins
     * parent into the clockwise one) being reflex under clockwise winding. Between walls of equal weight, or
     * parallel to within the angular resolution, where the turn has no sign, the bisector's direction answers.
     */
    function isReflexEdge(edge: InteriorEdge): boolean {
        const cwParent = clockwiseParent(edge);
        const wsParent = widdershinsParent(edge);
        const turnDecides = weightOf(cwParent.id) !== weightOf(wsParent.id)
            && !sineIsBelow(wsParent.basisVector, cwParent.basisVector, angularBar);
        return turnDecides
            ? crossProduct(wsParent.basisVector, cwParent.basisVector) > 0
            : dotProduct(cwParent.basisVector, getEdgeWithId(edge.id).basisVector) < 0;
    }

    function isPrimaryNonReflex(id: number): boolean {


        if (edgeRank(id) !== 'primary') {
            return false;
        }

        const interiorData = getInteriorWithId(id);
        return !isReflexEdge(interiorData);

    }

    /**
     * The wavefront vertex on `bisector` at a given PERPENDICULAR DISTANCE from the exterior edge
     * whose basis is `edgeBasis`.
     *
     * THE ARGUMENT IS A DISTANCE, NOT A TIME (W-spec W40): callers hold a local time and multiply it
     * by the weight of the exterior edge they are measuring against before calling. Keeping the
     * conversion at the call site is what lets one function serve callers measuring against
     * different edges.
     */
    function vertexAtOffset(bisector: PolygonEdge, edgeBasis: Vector2, perpendicular: number): Vector2 {
        const t = projectFromPerpendicular(bisector.basisVector, edgeBasis, perpendicular);
        return addVectors(graph.nodes[bisector.source].position, scaleVector(bisector.basisVector, t));
    }

    /**
     * The node at `position`, created if no existing node is within tolerance of it.
     *
     * THE BAR IS ARITHMETIC AND HELD, A COMPONENT-WISE BOX AT `ARITHMETIC_SAME_POINT_BOX` (journal
     * decisions 104/105, audit constraint C1). It is never the render floor: widening it to the floor —
     * merge by absorption, first-established wins — delivers every promised cure and breaks four
     * independent axes at once, taking Circle 16/32 from clean to unsolvable at 1e10/1e11, Circle 48's
     * scatter from 3 to 28 cells, the recursion census from 26 to 42, and the tiling identity from
     * exact to ~1e-7 (journal F27).
     *
     * ITS ROLE IS ARITHMETIC EQUALITY, NOT GEOMETRIC MERGING. It exists to recognise a position two
     * code paths computed by different arithmetic, and nothing more. If a position arriving here
     * needs a GEOMETRIC merge, the defect is that its path bypassed event resolution — which is a
     * question about the event layer, not about this number.
     *
     * NOR IS IT EXACT IDENTITY (journal-5 decision 167, register C12): the box and the simultaneity
     * window are one matched pair and move together or not at all (see `ARITHMETIC_SAME_POINT_BOX` in
     * constants.ts). Exact alone, with the window held, it trades `Near Regular Circle 48` at 2e11's 57%
     * tiling miss for an offset and a direction violation.
     *
     * PRECONDITION: `position` is finite. A NaN coordinate never compares equal to itself under an
     * absolute tolerance — the difference is NaN and every comparison against it is false — so the
     * lookup below misses and appends **a fresh node on every call**. An infinite one is no better.
     * A non-finite position is a defect upstream of this function, and failing loudly at the first
     * one beats accumulating duplicate nodes that no later pass can reconcile.
     */
    function findOrAddNode(position: Vector2, positionUncertainty: number): PolygonNode {
        if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
            throw new Error(`Cannot place a node at the non-finite position (${position.x}, ${position.y}).`);
        }
        const node = graph.nodes.find(n => {
            return vectorsAreEqual(n.position, position, ARITHMETIC_SAME_POINT_BOX);
        })
        if (node !== undefined) {
            // Two events landing on one node: the node answers for both, so it carries the larger budget.
            positionUncertainties[node.id] = Math.max(positionUncertainties[node.id] ?? 0, positionUncertainty);
            return node;
        }
        const index = graph.nodes.push({id: graph.nodes.length, position, inEdges: [], outEdges: []});
        positionUncertainties[index - 1] = positionUncertainty;
        return graph.nodes[index - 1];
    }

    function primaryWiddershinsBisector(edgeId: number): PolygonEdge {
        const targetNode = graph.nodes[getEdgeWithId(edgeId).target!];
        const bisectorId = targetNode.outEdges.find(e => edgeRank(e) === 'primary');
        if (bisectorId === undefined) {
            throw new Error(`No primary bisector found at target of edge ${edgeId}`);
        }
        return getEdgeWithId(bisectorId);
    }

    function primaryClockwiseBisector(edgeId: number): PolygonEdge {
        const sourceNode = graph.nodes[getEdgeWithId(edgeId).source];
        const bisectorId = sourceNode.outEdges.find(e => edgeRank(e) === 'primary');
        if (bisectorId === undefined) {
            throw new Error(`No primary bisector found at source of edge ${edgeId}`);
        }
        return getEdgeWithId(bisectorId);
    }

    interface EdgeSection {
        widdershinsBisector: InteriorEdge,
        clockwiseBisector: InteriorEdge
    }

    /**
     * The live segments of an exterior edge, READ FROM THE WAVEFRONT'S LINKS (skeleton wavefront-order spec,
     * decisions 5 and 19): each live bisector whose clockwise parent is the edge is a segment's widdershins
     * end, `from`, and its clockwise neighbour is the clockwise end, `to`.
     *
     * READ FROM THE LINKS, NEVER SORTED BY AN ID KEY. A key symmetric in a bisector's two parents ties on a
     * two-bisector ring whose bisectors share one parent pair, and id order then labels the pair backwards
     * (BSA.F95); and an id key presumes every ring is an interval of ids, which a ring joined from two loops is
     * not (BSA.F91). The links need neither presumption.
     *
     * In ascending order of `from`. Where several segments validate a split, every one is returned and the caller
     * chooses (skeleton join-and-divide spec, decision 5).
     *
     * A SEGMENT WHOSE `to` IS NOT LIVE THROWS (BSA.D293): it is a broken link (W1), and dropping it silently
     * would hide the break from the split that asked. No roster reaches it (0 of about 6.1 million segments).
     */
    function activeExteriorEdgeSegments(edgeId: number): EdgeSection[] {
        if (edgeRank(edgeId) !== 'exterior') {
            throw new Error("Can only find active sections for exterior edges.")
        }

        const segments = wavefrontSegmentsOf(context, edgeId);
        const broken = segments.find(segment => segment.to < graph.numExteriorNodes || acceptedEdges[segment.to]);
        if (broken !== undefined) {
            throw new Error(`Segment (e${broken.from}, e${broken.to}) of edge ${edgeId} ends on e${broken.to}, `
                + `which is not a live bisector: the wavefront's links are broken.`);
        }
        return segments
            .map(segment => ({
                widdershinsBisector: getInteriorWithId(segment.from),
                clockwiseBisector: getInteriorWithId(segment.to),
            }));
    }

    /** A section as a {@link WavefrontSegment}: its widdershins bisector is `from`, its clockwise bisector `to`. */
    function asSegment(edgeId: number, section: EdgeSection): WavefrontSegment {
        return {
            exteriorEdge: edgeId,
            from: section.widdershinsBisector.id,
            to: section.clockwiseBisector.id,
        };
    }

    const context: StraightSkeletonSolverContext = {
        graph,
        acceptedEdges: acceptedEdges,
        wavefront: makeWavefront(nodes.length),
        collisionCache: new Map() as CollisionCache,
        perceptualFloor,
        coaxialityFloor: coaxialLane,
        angularResolution: angularBar,
        simultaneityWindow: window,
        positionUncertainties,
        diagnostics: [],
        step: null,
        probe: activeWavefrontProbe(),
        getEdgeWithId,
        getEdges(idList: number[]): PolygonEdge[] {
            return idList.map(getEdgeWithId)
        },
        getEdgeWithInterior(interiorEdge: InteriorEdge): PolygonEdge {
            return graph.edges[interiorEdge.id]
        },
        getInteriorWithId,
        getInteriorEdges(idList: number[]): InteriorEdge[] {
            return idList.map(getInteriorWithId);
        },
        projectRay(edge: PolygonEdge): RayProjection {
            return {
                sourceVector: graph.nodes[edge.source].position,
                basisVector: edge.basisVector
            };
        },
        projectRayReversed(edge: PolygonEdge): RayProjection {
            return {
                sourceVector: graph.nodes[edge.source].position,
                basisVector: negateVector(edge.basisVector)
            };
        },
        projectRayInterior(edge: InteriorEdge): RayProjection {
            const polygonEdge = graph.edges[edge.id];
            return {
                sourceVector: graph.nodes[polygonEdge.source].position,
                basisVector: polygonEdge.basisVector
            }
        },
        clockwiseParent,
        widdershinsParent,
        weightOf,
        accept,
        acceptAll,
        isAccepted(edgeId: number): boolean {
            return edgeId < acceptedEdges.length && acceptedEdges[edgeId];
        },
        isAcceptedInterior(edge: InteriorEdge): boolean {
            return acceptedEdges[edge.id];
        },
        findOrAddNode,
        findSource(edgeId: number): PolygonNode {
            return graph.nodes[graph.edges[edgeId].source]
        },
        sourcePosition(edgeId: number): Vector2 {
            return graph.nodes[graph.edges[edgeId].source].position;
        },
        edgeRank,
        isPrimaryNonReflex,
        isReflexEdge,
        /** `offset` is a TIME (W-spec W16); the bound kept is the least time offered. */
        updateMaxOffset(edgeId: number, offset: number) {
            if (offset < 0) {
                return
            }
            const edgeData = getInteriorWithId(edgeId);
            if (edgeData.maxOffset === undefined) {
                edgeData.maxOffset = offset;
            }

            edgeData.maxOffset = Math.min(edgeData.maxOffset, offset);
        },
        widdershinsBisector: primaryWiddershinsBisector,
        clockwiseBisector: primaryClockwiseBisector,
        terminateEdgesAtPoint(edgeIds: number[], position: Vector2, positionUncertainty: number): PolygonNode {
            const node = findOrAddNode(position, positionUncertainty);
            addInEdges(node, edgeIds);
            edgeIds.forEach(id => {
                getEdgeWithId(id).target = node.id;
            });
            return node;
        },
        crossWireEdges(id1: number, id2: number): void {
            const edge1 = getEdgeWithId(id1);
            const edge2 = getEdgeWithId(id2);
            edge1.target = edge2.source;
            edge2.target = edge1.source;
            addInEdges(graph.nodes[edge1.source], [id2]);
            addInEdges(graph.nodes[edge2.source], [id1]);
        },
        parentEdges(interiorEdgeId: number): { clockwise: PolygonEdge; widdershins: PolygonEdge } {
            const interior = getInteriorWithId(interiorEdgeId);
            return {
                clockwise: clockwiseParent(interior),
                widdershins: widdershinsParent(interior),
            };
        },
        parentEdge(interiorEdgeId: number, direction: SkeletonDirection): PolygonEdge {
            const interior = getInteriorWithId(interiorEdgeId);
            return direction === SkeletonDirection.Clockwise
                ? clockwiseParent(interior)
                : widdershinsParent(interior);
        },
        exteriorParentsOfSubPolygon(interiorEdgeIds: number[]): number[] {
            const parents = interiorEdgeIds.map(id => getInteriorWithId(id).clockwiseExteriorEdgeIndex);
            parents.push(widdershinsParent(getInteriorWithId(interiorEdgeIds[0])).id);
            return parents;
        },
        validateSplitReachesEdge(bisectorId: number, edgeToSplitId: number, arrival: Arrival): WavefrontSegment[] {
            const splitIntersectionOptions: IntersectionType[] = ['converging']
            const bisectorRay = context.projectRayInterior(getInteriorWithId(bisectorId));
            const edgeBasis = getEdgeWithId(edgeToSplitId).basisVector;
            // The split edge's own weight: the bounding bisectors' travel along this edge is a
            // perpendicular DISTANCE from THIS edge's line, so it is the local time times THIS
            // edge's speed (W-spec W40).
            const splitWeight = weightOf(edgeToSplitId);
            const splitTime = timeOf(arrival);

            const segments = activeExteriorEdgeSegments(edgeToSplitId);

            // Every active segment is tested, because once the edge has split or engaged in a collapse anywhere, its shrinkage/expansion rate has changed.
            const validates = (segment: EdgeSection): boolean => {
                const {widdershinsBisector, clockwiseBisector} = segment;
                const widdershinsEdge = getEdgeWithId(widdershinsBisector.id);
                const clockwiseEdge = getEdgeWithId(clockwiseBisector.id);

                // IMPORTANT; NEVER REMOVE THIS COMMENT.
                // (DEPRECATED COMMENT: The basis vectors look the wrong way round, but this is the way that works.)
                // Update: this is correct now that the edge shrinkage/collapse is computed dynamically, using the active edge segments.
                // W-spec W30: each bounding bisector's BIRTH is its own arrival pair, and the
                // not-yet-born test is the division-free comparison against it. The local travel is
                // then a difference of TIMES. At unit weights both times are `d / 1.0`, so it is the
                // distance difference `offset - sourceOffset`, bit for bit.
                const widdershinsBirth = birthArrivalOf(widdershinsBisector, context);
                const clockwiseBirth = birthArrivalOf(clockwiseBisector, context);
                const clockwiseLocalTime = splitTime - timeOf(clockwiseBirth);
                const widdershinsLocalTime = splitTime - timeOf(widdershinsBirth);

                // A bounding bisector only exists from its own source offset onwards. Extrapolating
                // one backwards past its origin walks the endpoint the wrong way along the bisector,
                // which inflates the segment instead of shrinking it and lets a bisector appear to
                // strike an edge that is still occluded at this offset. Such a segment describes
                // geometry that does not exist yet, so it cannot validate a split.
                // S28 (C8 spec T14): "before the birth" is a same-moment question; its window is held
                // with the other six at `HELD_SIMULTANEITY_WINDOW` (T37 STOP; register C12, see the constant).
                const notYetBorn = (birth: Arrival) => compareArrivals(arrival, birth, HELD_SIMULTANEITY_WINDOW) < 0;
                if (notYetBorn(clockwiseBirth) || notYetBorn(widdershinsBirth)) {
                    splitLog.debug(
                        `Rejecting split of e${edgeToSplitId} by e${bisectorId} at time ${splitTime}: bounding bisector not yet born.`,
                    );
                    return false;
                }

                const cwVertex = vertexAtOffset(clockwiseEdge, edgeBasis, clockwiseLocalTime * splitWeight);
                const wsVertex = vertexAtOffset(widdershinsEdge, edgeBasis, widdershinsLocalTime * splitWeight);
                const cwRay = makeRay(cwVertex, negateVector(edgeBasis));
                const wsRay = makeRay(wsVertex, edgeBasis);
                const cwTest = intersectRays(bisectorRay, cwRay, coaxialLane, angularBar);
                const wsTest = intersectRays(bisectorRay, wsRay, coaxialLane, angularBar);
                const valid =  splitIntersectionOptions.includes(cwTest[2])
                    && splitIntersectionOptions.includes(wsTest[2]);

                if (!valid) {
                    splitLog.debug("Rejecting edge split.", cwVertex, cwTest,clockwiseEdge, wsVertex, wsTest, widdershinsEdge)
                }
                return valid;

            };

            // EVERY VALIDATING SEGMENT IN THE STEP, IN ASCENDING `from` (skeleton join-and-divide spec, decisions 4
            // and 5). Only a segment whose `from` stands in the current step is searched: a ring of another step is
            // another part of the region. Outside a step every segment is. The callers choose from the list: the
            // incenter paths take the first the neighbour guard does not refuse, the direct strike the first.
            // On one loop no split validates on more than one segment, nor outside its step (BSA.F95, BSA.F97).
            const members = currentStepMembers(context);
            return segments
                .filter(segment => members === null || members.has(segment.widdershinsBisector.id))
                .filter(validates)
                .map(segment => asSegment(edgeToSplitId, segment));
        },
        wavefrontVertexAt(bisectorId: number, time: number): Vector2 {
            // The construction `validateSplitReachesEdge` reads a segment's ends with (skeleton join-and-divide
            // spec, decision 12), against the
            // bisector's own clockwise parent: its local time is `time` less its birth time, carried to a
            // perpendicular distance from that parent's line by the parent's weight (W-spec W40) and walked along
            // the bisector from its source node. A bisector of anti-parallel parents has no rate against its
            // parent, and `projectFromPerpendicular` leaves it at its source.
            const interior = getInteriorWithId(bisectorId);
            const parent = clockwiseParent(interior);
            const localTime = time - timeOf(birthArrivalOf(interior, context));
            return vertexAtOffset(getEdgeWithId(bisectorId), parent.basisVector, localTime * weightOf(parent.id));
        },
    };

    return context;
}
