# Changelog

Changes to the three published packages: `@proc-geo/core`, `@proc-geo/test-fixtures` and `@proc-geo/dashboard`. A
release covers all three unless it says otherwise. While the version is `0.x`, a minor release can contain breaking changes.

## 0.3.1 (2026-12-24)

Fixes to `@proc-geo/dashboard` only, found by a site that embeds it.

- Pinching has the same zoom limits as the mouse wheel. The first pinch on a very small shape no longer makes the view
  jump.
- Lifting one finger after a pinch no longer makes the view jump, and is no longer taken for a tap.
- Panels fit in 280px. The terrain buttons, the "Take polygon" button and the playback bar no longer overflow on a
  narrow phone.
- The parcel sliders show rounded numbers. The values used are unchanged.
- The parcels report explains in plain words why a shape with holes has no parcels, without citing an internal note.

## 0.3.0 (2026-12-24)

The first release since 0.2.1 (2026-07-26). The straight skeleton takes holes and per-edge weights and reports how
each solve went, and there are new modules for parcels, recursive subdivision, articulated chains and terrain.

### Breaking changes

**`@proc-geo/core`**

- `areEqual`, `vectorsAreEqual` and `fp_compare` no longer have a default tolerance. Pass one as the last argument.
  TypeScript reports a missing one, but **plain JavaScript does not**: `areEqual(1, 1)` now returns `false`.
- `FLOATING_POINT_EPSILON`, `NO_COLLISION_SENTINEL` and `hasInteriorLoop` are removed.
- The solver removes boundary vertices too close to a straight line to be seen. A graph can therefore have fewer
  exterior nodes than the input has vertices, which shifts the node and edge ids after them. `solveSkeleton` reports
  where each input vertex and edge landed in `loopMaps`.
- The step machinery exported for debugging (collision, split and bisection functions and their types) has changed
  shape in places. Check any code that calls it directly.

**`@proc-geo/test-fixtures`**

- `ALL_TEST_POLYGONS` is removed. Use `CLEAN_TEST_POLYGONS` for the fixtures that solve cleanly, or `FULL_CORPUS` to
  include those with known defects.

**`@proc-geo/dashboard`**

- `ScenePrimitive` has a new member, `SceneRegion` (`type: 'region'`). An exhaustive `switch` over it needs a new case.
- The Copy Vertices button in `ControlsPanel` writes the versioned geometry payload, not a bare JSON array. Paste still
  accepts both.

### Deprecated

- `runAlgorithmV5` and `runAlgorithmV5Stepped`. Use `solveSkeleton` and `solveSkeletonStepped`, which fix the winding
  for you and say when a result is incomplete.

### Added

**`@proc-geo/core`**

- `solveSkeleton` and `solveSkeletonStepped`: a `complete` flag, named diagnostics, and a typed `SkeletonInputRefusal`
  for input that cannot be solved.
- Holes, passed on `options.holes`.
- Per-edge wavefront speeds, passed on `options.weights` and on each hole.
- Offset rings, strips and parcels cut from a solved skeleton: `computeOffsetRings`, `computeStrips`, `sliceStrips`.
- Skeleton trees and spines: `buildSkeletonTree`, `extractSpine`.
- Recursive subdivision, with settings per level: `subdivideRecursively`.
- Stroke pipeline: closed loops, a capture gate, and erasing by retracing the line.
- Reducing a stroke to a polygon of limited vertex count: `strokeToBudgetedPolygon`, `strokeToStraightenedPolygon`.
- An articulated-chain constraint solver: `solveArticulation`.
- Terrain sampling and slope checks: synthetic samplers, a sampler over a bundled patch of
  [mapgen4](https://github.com/redblobgames/mapgen4) terrain, and `evaluatePolygonSlopes`.
- A versioned JSON format for exchanging vertices: `serialiseGeometryPayload`, `parseGeometryPayload`.

**`@proc-geo/test-fixtures`**

- 60 single-loop polygons, up from 35, in a clean and a known-defect roster.
- `HOLED_TEST_POLYGONS` (21 outlines with holes) and `WEIGHTED_TEST_POLYGONS` (12 polygons with edge weights).
- `createStrokeSampler`, for generating pen strokes in tests.

**`@proc-geo/dashboard`**

- Components, stores and hooks for parcels with terrain, recursive subdivision, and articulated chains.
- `EdgeWeightsPanel`, holed fixtures in the skeleton viewer, and warnings for incomplete solves.
- Pen-stroke panel for copying a stroke as a polygon, and live retrace erasing while drawing.

### Fixed

- Many skeletons that were wrong or incomplete, including on rectilinear, near-regular and nearly straight outlines,
  and on polygons far from the origin.

### Known limitations

- **Collinear edges that face the same way,** such as either side of a wing, can still cause trouble. The skeleton can
  contain an extra zero-length edge that starts and ends at the same node, with `complete: true` and no diagnostic. When
  the edges are only nearly collinear, as on a rotated shape, a node can be misplaced, usually with a
  `causality-violation` diagnostic.
- **A weighted solve can still be wrong.** On random weighted polygons without holes, about 2% came back `complete`
  with an edge running backwards in time, which a `causality-violation` diagnostic reports. A weighted polygon with
  holes can, rarely, come back `complete` and wrong with no diagnostic at all.
- **Some inputs with holes are refused or come back incomplete,** including holes that touch the outline or each other,
  and some layouts where several events coincide.
- **Parcel slicing is not designed for regions with holes.** `sliceStrips` returns a strip that has a hole in it as one
  whole parcel, and the dashboard's parcel pipeline stops before slicing such a region.
