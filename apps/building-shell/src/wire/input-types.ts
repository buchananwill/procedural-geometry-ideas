// The prototype's own input@2 surface (journal decision 138, B2): its constants, its types (each a `z.output` of a
// refined schema, as decision 125 asks), and refinement as a function. The refinement file holds schemas only, since
// the vendored UE refinement will overwrite it. Browser-safe.
import type {z} from 'zod';
import {RING_SIDES} from '../fixture.ts';
import {
  BuildingShellInputV2Schema, ProvenanceV2Schema, RingV2Schema, SideV2Schema, Vec2V2Schema,
} from './refinements/building-shell-input.ts';

export type BuildingShellInputV2 = z.output<typeof BuildingShellInputV2Schema>;

/** Journal decision 371: every `schemaVersion` the prototype reads, 1 and 2, typed from the refined schema. */
export type InputSchemaVersion = BuildingShellInputV2['schemaVersion'];

/**
 * The `schemaVersion` this prototype writes (decision 127: the prototype pins its value; journal decision 371: 2), one
 * of the versions the refined schema reads (decision 142, N2). Version 1 is read too, never written.
 */
export const INPUT_SCHEMA_VERSION = 2 satisfies InputSchemaVersion;

/** Decision 126: the frame every file's numbers are in, typed from the refined schema. Geometry is never converted. */
export const INPUT_FRAME: BuildingShellInputV2['frame'] = 'UE actor-local, cm, Z up, left-handed';

/**
 * A wire Ring has one corner per side, four (decision 126), derived from the compass sides (decision 142, N5).
 * tests/wire-types.test.ts checks the refinement's array lengths against it.
 */
export const RING_CORNERS: typeof RING_SIDES.length = RING_SIDES.length;

/**
 * Journal decision 143, F4: a Pitched side's solved pitch must lie in [WIRE_MIN_PITCH_DEG, WIRE_MAX_PITCH_DEG], or
 * it is refused, since a pitch outside it can crash the build. The floor is 7° (decision 144): WP3.7's sweep found
 * narrow failing pockets between 5.86° and 6.9°, and is green from 6.91° to 75°. Content's own pitches are 22.5°, 30°
 * and 45°.
 */
export const WIRE_MIN_PITCH_DEG = 7;
export const WIRE_MAX_PITCH_DEG = 75;

/**
 * Spec decision 16 as amended (journal decision 137): the wire format's corner slack, the second exception to
 * `SHELL_TOLERANCE_CM`. A corner within it of the 1/1024 cm grid is snapped by `snapCm`; one beyond it is refused.
 */
export const WIRE_CORNER_SNAP_CM = 1e-6;

/**
 * Journal decision 140, F4: the `defaultDeg` of a wire Ring with no Pitched side. In range by construction, and read
 * only by its unlisted sides (decision 153): a gable carries its own run's pitch.
 */
export const WIRE_GABLE_ONLY_DEG = 45;

export type WireRing = z.output<typeof RingV2Schema>;
export type WireSide = z.output<typeof SideV2Schema>;
export type WireVec2 = z.output<typeof Vec2V2Schema>;
export type WireProvenance = z.output<typeof ProvenanceV2Schema>;
/** One solved run along a side (decision 149). */
export type WireRun = WireSide['runs'][number];
export type WireSolvedForm = WireRun['form'];
/** A GableEnd run's facing strategy on the wire (per-stretch gable settings decision 12). */
export type WireFacing = WireRun['facing'];
export type WireRequest = WireSide['request'];

/** A file refused, with every reason found, one line each. */
export interface RefusedInput { ok: false; errors: string[] }

/** A parsed JSON value tightened to input@2's required shape. */
export interface RefinedInput { ok: true; value: BuildingShellInputV2 }

export type RefineResult = RefinedInput | RefusedInput;

/** One Zod issue as a line naming its path. */
export const issueLine = (i: z.core.$ZodIssue): string => `${i.path.length ? i.path.join('.') : '(root)'}: ${i.message}`;

/**
 * Tightens any JSON value to input@2's required shape, omitted fields at their USTRUCT defaults. A version-1 file is
 * read alike (journal decision 371), its `schemaVersion` kept as written.
 */
export function refineInput(json: unknown): RefineResult {
  const r = BuildingShellInputV2Schema.safeParse(json);
  return r.success ? {ok: true, value: r.data} : {ok: false, errors: r.error.issues.map(issueLine)};
}
