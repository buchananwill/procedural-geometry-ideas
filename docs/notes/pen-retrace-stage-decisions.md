---
title: "Pen Retrace Stage: Fixed Design Decisions"
type: decision-spec
area: dashboard
status: completed
date: 2026-12-06
verified_by: [packages/core/tests/stroke-spline/retrace.test.ts, packages/core/tests/stroke-spline/capture-gate.test.ts, packages/core/tests/stroke-spline/stroke-sampler.test.ts, packages/dashboard/tests/components/live-stroke-session.test.ts, packages/dashboard/tests/stores/usePenStrokeStore.test.ts]
---

# Pen Retrace Stage

A pen stroke that backtracks over its own just-drawn stretch erases that stretch (PBA.D3). This spec fixes the retrace
maths as a port-shaped, incremental step in `@proc-geo/core` with a batch fold built on it (PBA.D4), a capture gate
that mirrors the C++ `FPenStrokeCapture::OfferTick` (PBA.D8), the two as the pipeline's first stages (PBA.D5), and the
`/pen-stroke` sandbox UI that shows and tunes them (PBA.D10). It fixes declarations (§1, in code blocks) and behaviour
(§2, in numbered requirements), and carries no function bodies. Decisions the lead's rulings did not fix are marked
**(spec writer)**.

## 1. Type Roster

**`packages/core/src/stroke-spline/types.ts`** (additions and changes)

```ts
/** Admits a capture sample only once it is far enough from the last admitted one. */
export type CaptureGateConfig =
    | { variant: 'pass-through' }
    | { variant: 'min-distance'; distance: number };

/** Erase-on-backtrack. Every length is in stroke units; the sandbox's are screen pixels. */
export type RetraceConfig =
    | { variant: 'pass-through' }
    | {
          variant: 'corridor';
          captureRadius: number;  // r: corridor half-width while drawing or pending
          exitRadius: number;     // corridor half-width while engaged; precondition exitRadius >= captureRadius
          engageDistance: number; // d: straight-line retreat from the kept end that engages erasing
          searchWindow: number;   // W: arc length, back from the kept end, that projection may land in
          maxAngleDeg: number;    // direction gate: widest angle between motion and the reversed tangent
          motionChord: number;    // shortest displacement that defines a motion direction
      };

export interface StrokePipelineConfig {
    captureGate?: CaptureGateConfig; // new; omitted is identical to pass-through
    retrace?: RetraceConfig;         // new; omitted is identical to pass-through
    smoothing: SmoothingConfig;
    simplification: SimplificationConfig;
    cornerDetection: CornerDetectionConfig;
    fitting: FittingConfig;
    closure?: ClosureConfig;
}

export interface RetraceTally {
    eraseEvents: number;   // engagements
    erasedSamples: number; // kept points removed by cuts plus pending samples dropped on engagement
}

export interface PipelineRetraceReport extends RetraceTally {
    admittedCount: number; // capture samples the gate admitted
}

export interface StrokePipelineResult {
    raw: StrokePoint[];               // was: the capture; now the gated, retraced stroke
    retrace: PipelineRetraceReport;   // new
    smoothed: StrokePoint[];
    simplified: StrokePoint[];
    corners: CornerDetectionResult;
    fit: FitResult | null;
    correspondence: Vector2[];        // index-matched to `raw`, unchanged
    closed: boolean;
}
```

**`packages/core/src/stroke-spline/retrace.ts`** (new)

```ts
export type RetracePhase = 'drawing' | 'pending' | 'engaged';

/** Owned by the caller and mutated only by `stepRetrace` and `finishRetrace`, as the C++ struct will be. */
export interface RetraceState {
    phase: RetracePhase;
    kept: StrokePoint[];         // the committed stroke
    keptArc: number[];           // cumulative arc length, index-matched to `kept`; keptArc[0] === 0
    pending: StrokePoint[];      // drawn, not yet committed
    motionTrail: StrokePoint[];  // recent offered samples, for the motion chord
}

export type RetraceAction = 'append' | 'pend' | 'flush' | 'engage' | 'cut' | 'drop' | 'disengage';

/** `kept` was truncated to its first `keepCount` points; when t > 0 a point lerped from old kept[keepCount - 1] to old kept[keepCount] at `t` was appended. */
export interface RetraceCut {
    keepCount: number;
    t: number;
}

export interface RetraceStepResult {
    action: RetraceAction;
    cut: RetraceCut | null;         // non-null exactly when action is 'engage' or 'cut'
    removed: StrokePoint[];         // kept points the cut removed, in stroke order
    droppedPending: StrokePoint[];  // non-empty only when action is 'engage'
}

export interface RetraceResult extends RetraceTally {
    points: StrokePoint[];
}

export function createRetraceState(): RetraceState;
export function stepRetrace(state: RetraceState, sample: StrokePoint, config: RetraceConfig): RetraceStepResult;
export function finishRetrace(state: RetraceState): void;
export function retraceStroke(samples: StrokePoint[], config: RetraceConfig): RetraceResult;
```

**`packages/core/src/stroke-spline/capture-gate.ts`** (new)

```ts
export function isAdmitted(lastAdmitted: StrokePoint | null, sample: StrokePoint, config: CaptureGateConfig): boolean;
export function gateCapture(capture: StrokePoint[], config: CaptureGateConfig): StrokePoint[];
```

**`packages/core/src/stroke-spline/stroke-point.ts`** (new) — receives `lerpStrokePoint`, moved unchanged out of
`smoothing.ts` and exported, because the cut's lerped point and Chaikin both need it.

```ts
export function lerpStrokePoint(a: StrokePoint, b: StrokePoint, t: number): StrokePoint;
```

**`packages/core/src/stroke-spline/pipeline.ts`** (additions; `DEFAULT_STROKE_PIPELINE_CONFIG` is unchanged)

```ts
export const CAPTURE_GATE_VARIANT_DEFAULTS: Record<CaptureGateConfig['variant'], CaptureGateConfig> = {
    'pass-through': { variant: 'pass-through' },
    'min-distance': { variant: 'min-distance', distance: 3 },
};

export const RETRACE_VARIANT_DEFAULTS: Record<RetraceConfig['variant'], RetraceConfig> = {
    'pass-through': { variant: 'pass-through' },
    'corridor': {
        variant: 'corridor',
        captureRadius: 8,
        exitRadius: 12,
        engageDistance: 16,
        searchWindow: 64,
        maxAngleDeg: 35,
        motionChord: 6,
    },
};

export function runStrokePipeline(capture: StrokePoint[], config: StrokePipelineConfig): StrokePipelineResult; // was: (raw, config)
```

**`packages/dashboard/src/stores/usePenStrokeStore.ts`** (changes)

```ts
export interface PenStrokeStoreState {
    capture: StrokePoint[];            // was: rawPoints; the ungated capture, the fixture until redrawn
    captureGate: CaptureGateConfig;    // new
    retrace: RetraceConfig;            // new
    liveFitEnabled: boolean;           // new, view-level
    // ...every other existing field unchanged
    beginStroke: () => void;                        // was: (p: StrokePoint) => void
    endStroke: (capture: StrokePoint[]) => void;    // was: () => void
    setCaptureGate: (config: CaptureGateConfig) => void;
    setRetrace: (config: RetraceConfig) => void;
    setLiveFitEnabled: (enabled: boolean) => void;
    // appendPoint: removed
}
```

**`packages/dashboard/src/components/pen-stroke/live-stroke-session.ts`** (new, pure: imports nothing from React)

```ts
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
    capture: StrokePoint[];             // every offered sample, ungated
    lastAdmitted: StrokePoint | null;
    head: StrokePoint;                  // the latest offered sample
    retrace: RetraceState;
    ghosts: RetraceGhost[];
    liveFit: StrokePipelineResult | null;
}

export function openLiveStrokeSession(first: StrokePoint, settings: LiveStrokeSettings, nowMs: number): LiveStrokeSession;
export function offerLiveSample(session: LiveStrokeSession, sample: StrokePoint, nowMs: number): void;
export function pruneGhosts(session: LiveStrokeSession, nowMs: number): void;
export function liveVisiblePoints(session: LiveStrokeSession): StrokePoint[]; // kept followed by pending
```

**`packages/dashboard/src/components/pen-stroke/useLiveStroke.ts`** (new)

```ts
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

export function useLiveStroke(refs: LiveLayerRefs): LiveStrokeControls;
```

**`packages/dashboard/src/components/pen-stroke/PenStrokeLiveLayer.tsx`** (new)

```ts
export interface PenStrokeLiveLayerProps {
    refs: LiveLayerRefs;
}
export default function PenStrokeLiveLayer(props: PenStrokeLiveLayerProps): JSX.Element;
```

**`packages/dashboard/src/components/pen-stroke/PenStrokeRetraceSection.tsx`** (new) — the pipeline panel's first
section: the capture gate and retrace controls, the live-fit switch and the readout.

**Tests** — `packages/core/tests/stroke-spline/retrace.test.ts` and
`packages/core/tests/stroke-spline/capture-gate.test.ts` (new).

## 2. Decisions

### The step and the fold

1. **`stepRetrace` is the unit the C++ team ports**: it is deterministic, reads no clock, and mutates only the
   `RetraceState` it is given, never the sample; `kept` holds the offered sample objects themselves, which nothing
   mutates.
2. **`retraceStroke` is `createRetraceState`, then `stepRetrace` on each sample in order, then `finishRetrace`**, with
   `points` the final `kept` and the tally summed from the step results, so incremental and replayed results are equal
   by construction (PBA.D4).
3. **`finishRetrace` flushes the pending samples into `kept` and sets the phase to `drawing`**: a hesitation that never
   reached the engage distance is not an erase, so pen-up keeps it (spec writer).
4. **Under `pass-through` every step's action is `append`**, the motion trail is not maintained, and `retraceStroke`
   returns a new array equal to its input with a zero tally.
5. **`kept` only ever grows by appending an offered sample or a cut's lerped point**, and appending recomputes nothing:
   `keptArc` gains one entry, the previous entry plus the new segment's length.
6. **A step's action is one of seven**, each named by `RetraceAction`: `append` adds the sample to `kept`; `pend` adds it
   to `pending`; `flush` appends `pending` then the sample and sets phase `drawing`; `engage` cuts, drops `pending` and
   sets phase `engaged`; `cut` cuts; `drop` discards the sample; `disengage` appends the sample and sets phase
   `drawing`.

### The predicates (PBA.D6, made exact)

7. **The motion direction** of a sample `p` is `p − q`, where `q` is the newest entry of `motionTrail` at distance at
   least `motionChord` from `p`; when no entry qualifies the direction is **undetermined**. After the step, `p` is
   appended to the trail and every entry older than the newest one at least `motionChord` from `p` is removed. Measuring
   over a chord rather than the last step makes the direction independent of sample density and blind to tremor smaller
   than the chord (spec writer).
8. **The direction gate** passes a kept segment with unit tangent `τ` (from its first point to its second) when
   `dot(m̂, τ) ≤ −cos(maxAngleDeg)`, `m̂` the unit motion direction. Worked example at 35°: retracing `m̂ = (−1, 0)` over
   an outbound `τ = (1, 0)` gives −1 ≤ −0.819, passes; drawing on `m̂ = (1, 0)` gives +1, fails; a 60° return leg gives
   −0.5, fails.
9. **The projection is sought only among gate-passing segments**: of the positive-length segments of `kept` that lie
   in the last `searchWindow` of arc length (each clamped to arc positions in `[max(0, L − searchWindow), L]`, `L` the
   kept length) and pass the direction gate, it is the nearest point to `p`, ties going to the later segment. Taking the
   nearest point of the whole polyline instead would always find the pen's own just-appended trail one sample spacing
   away, shrinking the corridor to the sample spacing; the gate therefore selects the projection rather than vetting it
   (spec writer).
10. **A projection lies at the end** when it is at parameter `t = 1` of a segment `i` with `keptArc[i + 1] === L`, and
    **behind the end** otherwise. There is no projection when the direction is undetermined, `kept` has fewer than two
    points, or no segment qualifies.
11. **The corridor test** holds when a projection exists and its distance to `p` is at most `captureRadius` in phase
    `drawing` or `pending`, and at most `exitRadius` in phase `engaged`.
12. **The retreat** of `p` is its straight-line distance from the last point of `kept`. It is measured in a straight
    line rather than in arc length because a scribble at a pause adds arc length without the pen going anywhere
    (spec writer).
13. **In phase `drawing`**: an undetermined direction, a failed corridor test or a projection at the end gives `append`;
    a projection behind the end with retreat at least `engageDistance` gives `engage`; otherwise `pend`.
14. **In phase `pending`**: an undetermined direction gives `pend`; a failed corridor test or a projection at the end
    gives `flush`; a projection behind the end with retreat at least `engageDistance` gives `engage`; otherwise `pend`.
    Holding on an undetermined direction is what keeps a pause from flushing or engaging (spec writer).
15. **In phase `engaged`**: an undetermined direction gives `drop`; a failed corridor test (against `exitRadius`) or a
    projection at the end gives `disengage`, so drawing resumes from the cut; otherwise `cut`.
16. **The cut** at a projection on segment `i` at parameter `t` truncates `kept` and `keptArc` to their first `i + 1`
    entries and, when `t > 0`, appends `lerpStrokePoint(kept[i], kept[i + 1], t)`; the step reports it as
    `RetraceCut { keepCount: i + 1, t }` and lists the removed points. Cutting at the exact projection rather than at the
    previous sample keeps the end under the pen, so the next retreating sample is strictly behind it and erasing does
    not stutter into a disengage while the samples keep retreating (spec writer). A sample that lands on the cut end
    instead, such as jitter at a pause mid-erase, projects at the end and disengages (decision 15; PBA.D25, F4).
17. **The C++ host mirrors a cut on its parallel per-sample arrays** (`RawSamplesWorld`, PBA.F1) from `RetraceCut`
    alone: truncate to `keepCount`, then append the lerp at `t` when `t > 0`.
18. **Retrace never erases the first sample** (PBA.D9): a cut keeps at least `kept[0]` because `keepCount ≥ 1`, and a
    `kept` of one point has no projection, so retracing past the anchor disengages and draws on from it.
19. **The erase cone is at most `asin(captureRadius / engageDistance)`**, 30° at the defaults, and 19.5° to 22.4° for
    a stroke sampled at 3 px, depending on float rounding at the second return sample (below). The retreat is the straight-line distance from the kept end (decision 12) and the corridor
    bounds the perpendicular offset from the line, so a straight return leg at angle `θ` from the kept end sits
    `engageDistance · sin θ` off the line when its retreat reaches `engageDistance`, and it engages only while that is
    at most `captureRadius`. That 30° is a ceiling, reached only with the kept end at the corner. The return leg's
    first samples come before the motion chord reads backwards (decision 7), so they have no direction and append
    (decision 13), which moves the kept end onto the leg. At 3 px sampling the first return sample, 3 px from the
    corner, appends, and the retreat from it reaches `engageDistance` at a leg distance of 19 px, so the engaging sample
    is the one at 21 px and the cone is `asin(8 / 21)`, about 22.4°. A 25° leg is 8.87 px off the line at 21 px, leaves
    the corridor and never erases. The second return sample lies exactly one `motionChord` from the corner, so whether
    it has a direction is decided by float rounding; where it has none it appends too, the kept end is 6 px onto the
    leg, and the cone narrows to `asin(8 / 24)`, about 19.5°. The cone approaches 30° only as the sample spacing nears
    `motionChord`. A return leg at a wider angle than the cone leaves the corridor before it retreats far enough to
    engage, whatever the direction gate allows.

### Defaults, in screen pixels (PBA.D7)

20. **`captureRadius` 8 px**: a hand retracing its own line stays within about 5 px of it, and 8 leaves margin while
    staying under the spacing of two lines drawn deliberately side by side.
21. **`exitRadius` 12 px, 1.5 × `captureRadius`**: a wobble mid-erase that strays just past the capture radius does not
    end the erase.
22. **`engageDistance` 16 px, 2 × `captureRadius`**: about five gated samples of sustained retreat, longer than a
    corner's overshoot and short enough to read as immediate.
23. **`searchWindow` 64 px, 4 × `engageDistance`**: it holds the whole pending stretch plus a fast frame's jump, and only
    a loop under about 20 px across falls inside it, where the direction gate then separates closing from retracing.
24. **`maxAngleDeg` 35°**: a hand's heading wanders some 20–25° over a 6 px chord when retracing, and 35° accepts that
    while refusing a meant 60° corner.
25. **`motionChord` 6 px, 2 × the gate distance**: a direction always spans at least two gated steps, so a single
    3 px tremor step never sets one.
26. **Core's `DEFAULT_STROKE_PIPELINE_CONFIG` leaves both new stages unset**, so every existing caller and test is
    unchanged; the sandbox store turns them on with the variant defaults, as it already does for closure.

### Capture gate (PBA.D8)

27. **The capture gate lives in core**, because the batch pipeline and the live session must apply the same predicate
    and a predicate two layers share is domain logic (spec writer).
28. **`isAdmitted` admits a sample when there is no last admitted sample, or when its distance from the last admitted
    sample is at least `distance` (inclusive)**; `pass-through` admits every sample. No final sample is force-admitted
    at pen-up, as in `OfferTick`.
29. **`gateCapture` returns the admitted samples in order**, a new array; the store keeps the ungated capture, so a
    replay can compare gated against ungated.

### Pipeline integration (PBA.D5)

30. **`runStrokePipeline` gates the capture, retraces the admitted samples, and runs smoothing onward on the retraced
    stroke**, which is `result.raw`; `result.retrace` reports the admitted count and the tally.
31. **`correspondence` stays index-matched to `result.raw`**, and `lerpStroke(result.raw, result.correspondence, α)` is
    unchanged, because the retraced stroke is what every later stage, closure included, consumes.
32. **When the retraced stroke has fewer than two points the pipeline skips its later stages**: `smoothed`, `simplified`
    and `corners.points` are copies of `raw`, `cornerIndices` is empty, `fit` is null, `correspondence` is `raw`'s
    positions and `closed` is false (spec writer).
33. **Every store setting reruns the whole pipeline from `capture`**, as every stage change does today; a gate or
    retrace change is therefore tuned by replaying the drawn stroke.
34. **The store's `rerun` sets `copySummary` only when `result.raw` has at least two points**, and null otherwise.

### Store

35. **`rawPoints` is renamed `capture`**, because `result.raw` now names the retraced stroke and the two must not share
    a word (spec writer).
36. **Live drawing state never goes through the store** (spec writer): `beginStroke()` sets `isDrawing` and clears the
    result, and `endStroke(capture)` stores the whole ungated capture once, at pen-up, and reruns. This extends the
    sandbox's rule for 120 Hz hover data to drawing, which today writes the store on every pointermove.
37. **`setRetrace` raises `exitRadius` to `captureRadius` when it is below it**, which is how the core precondition is
    met; core does not check it.
38. **Store defaults**: `captureGate` is `CAPTURE_GATE_VARIANT_DEFAULTS['min-distance']`, `retrace` is
    `RETRACE_VARIANT_DEFAULTS['corridor']`, and `liveFitEnabled` is false.

### Live session and canvas (PBA.D10)

39. **The live session snapshots its settings at pen-down from the store** and reads nothing else until pen-up.
40. **`offerLiveSample` appends the sample to `capture`, sets `head`, and steps the retrace only when `isAdmitted`
    passes**; on an admitted sample with live fit on, it reruns `runStrokePipeline(liveVisiblePoints(session),
    settings.pipeline)` into `liveFit` when there are at least two visible points (PBA.F1: the C++ pen refits on every
    admitted sample).
41. **Each step's `removed` and `droppedPending` become ghosts**, the removed stretch drawn with the new kept end
    prepended so it joins the stroke; `pruneGhosts` drops ghosts older than 500 ms (spec writer).
42. **`useLiveStroke` holds the session in a ref and draws it from a `requestAnimationFrame` loop that writes the Konva
    nodes directly**, as the hover preview does; the loop starts on `begin` and stops itself once the session is closed
    and no ghost remains.
43. **`end` closes the session and calls `endStroke` with the session's `capture`**; from then on the canvas shows the
    batch result, which equals the live state by decision 2.
44. **`PenStrokeLiveLayer` draws, in order**: a pool of 12 ghost lines, reused round-robin, in `#ff6b6b` at opacity
    `0.8 × (1 − age / 500 ms)`; the kept stroke in the existing drawing grey; the pending stretch from the kept end in
    `#ffd43b`; the live fit's `correspondence` in the existing stroke cyan when live fit is on, with the kept stroke
    dropped to opacity 0.35; and the head ring (spec writer).
45. **The head ring** is an unfilled circle at `head`, radius `captureRadius` in phases `drawing` and `pending` and
    `exitRadius` in phase `engaged`, stroked grey, yellow and red by phase, and hidden when retrace is `pass-through`
    (spec writer).
46. **`PenStrokeCanvas` delegates pen-down, pointermove while drawing and pen-up to `useLiveStroke`**, renders
    `PenStrokeLiveLayer`, stops subscribing to the capture, and draws its React stroke line only from the result when
    not drawing; the file does not grow.

### Pipeline panel

47. **`PenStrokeRetraceSection` is the pipeline panel's first section**, its own file under the 150-line component cap,
    rendered by `PenStrokePipelinePanel` above smoothing.
48. **It holds a `Capture gate` dropdown** (`Pass-through`, `Min distance`) with `Gate distance (px)` 0.5–12, step 0.5.
49. **It holds a `Retrace` dropdown** (`Pass-through`, `Corridor`) with, for `corridor`: `Capture radius (px)` 2–32
    step 1; `Exit radius (px)` from the current capture radius to 48, step 1; `Engage distance (px)` 4–64 step 1;
    `Search window (px)` 16–256 step 4; `Max angle (deg)` 10–80 step 5; `Motion chord (px)` 1–24 step 0.5.
50. **A `Live fit while drawing` switch** sets `liveFitEnabled`.
51. **The readout**, shown when a result exists, reads `{capture.length} captured → {admittedCount} admitted →
    {raw.length} kept · {eraseEvents} erase events, {erasedSamples} samples erased`.

### Tests

52. **The fixtures are built in the test file at C++-like density**: polylines sampled every 3 px of arc length with
    every vertex included, `t` advancing 16 ms per sample, and run under `RETRACE_VARIANT_DEFAULTS['corridor']`.
53. **Straight out-and-back** `(0,0)→(200,0)→(100,0)` ends with `kept`'s last point at `(100,0)`, every `kept` point on
    `y = 0` with x strictly increasing, and one erase event.
54. **A hairpin inside the corridor erases**: `(0,0)→(150,0)`, a semicircle of radius 3, back along `y = 6` to `(0,6)`
    gives one erase event and no `kept` point beyond x = 3.
55. **A meant 60° corner survives**: `(0,0)→(150,0)` then 150 px at 60° from the reversed heading gives `points` equal
    to the samples and no erase event.
56. **A loop closing on its start survives**, at radius 40 and at radius 8, each a full lap plus 30 px past the start:
    `points` equal the samples and no erase event.
57. **A switchback wider than the corridor survives**: `(0,0)→(150,0)`, a semicircle of radius 12, back to `(0,24)`.
58. **Jitter at a pause does not erase**: `(0,0)→(100,0)`, then 24 ungated samples at `(100 + 2.5 cos 2.4k,
    2.5 sin 2.4k)`, then on to `(160,0)`: `points` equal the samples and no erase event.
59. **Retrace to the start keeps the first sample**: `(0,0)→(120,0)→(0,0)` leaves `kept[0]` equal to the first sample
    and no `kept` point beyond x = 3; continuing to `(−30,0)` leaves every later `kept` point at x < 0.
60. **Drawing resumes from the cut**: `(0,0)→(150,0)→(90,0)→(90,60)` gives one erase event, no `kept` point with
    x > 90, and every `kept` point with y > 0 at x = 90, the last at `(90,60)`.
61. **The batch fold equals the incremental steps** over every fixture above: stepping then `finishRetrace` gives the
    same `kept` as `retraceStroke`, and the summed step results give its tally.
62. **Every fixture keeps its first sample** as `points[0]`.
63. **Pass-through is identity**: `retraceStroke` and `gateCapture` under `pass-through` return their input's values,
    and `runStrokePipeline` with both stages omitted deep-equals it with both explicitly `pass-through`.
64. **The capture gate** admits the first sample, admits a sample at exactly the gate distance, refuses one below it, and
    on a 0.5 px-dense line admits samples no closer than 3 px to their predecessor.
65. **The pipeline integration**: on an out-and-back capture with the store's defaults, `result.raw` equals
    `retraceStroke(gateCapture(capture)).points`, `correspondence.length === raw.length`, and a single-sample capture
    gives a one-point `raw`, a null `fit` and a one-point `correspondence`.

## 3. Deferred

- A discrete undo command or modifier: a separate feature the C++ side adds on its own terms (PBA.D3).
- Dashboard component and hook tests: the dashboard has no React test harness; the live session's maths is core's,
  which the core suite pins.
- The handoff note to the C++ team (PBA.D11): written at the arc's close, from this spec as built.
- A time-based gate or a 24 Hz preview throttle (PBA.F2): the sandbox has no frame budget to protect.

## 4. Retirement

- `usePenStrokeStore.appendPoint` is deleted; `rawPoints` becomes `capture`; `beginStroke` loses its argument and
  `endStroke` gains the capture.
- `PenStrokeCanvas`'s subscription to the capture and its drawing-time stroke from it are deleted.
- `lerpStrokePoint` leaves `smoothing.ts` for `stroke-point.ts`.
