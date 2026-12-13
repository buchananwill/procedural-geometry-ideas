// Journal decisions 129, 131 and 152: the golden set's records, built from a fixture's build, and the manifest's schema.
// The port diffs against these and reads their shapes (decision 155, B8, B10 and N5), so each derives from the
// pipeline's own types. Port-ready is named by the commit that lands them. Browser-safe: the writer and the drift test
// do the I/O.
import {z} from 'zod';
import {EDGE_KINDS} from './edges.ts';
import {PlanRefusal} from './errors.ts';
import {plateRings} from './cover.ts';
import {RING_SIDES, storeysOf} from './fixture.ts';
import type {ShellFixture} from './fixture.ts';
import type {ShellMesh} from './mesh.ts';
import {ringLoops, ringSideLines, unionWallForms} from './ring-forms.ts';
import type {ShellReport} from './shell.ts';
import {roofForms} from './storey.ts';
import type {RawPart, StoreyForms} from './storey.ts';
import type {FaceTag, PartlessTag, Plane3} from './tags.ts';
import type {ShellUnion} from './union.ts';
import {readInput, snapRunSpans, writeInput} from './wire/input-adapter.ts';
import type {AdaptedInput} from './wire/input-adapter.ts';
import {WIRE_CORNER_SNAP_CM} from './wire/input-types.ts';
import type {BuildingShellInputV2, WireSide} from './wire/input-types.ts';

/** A mesh's flat arrays, as `manifold-3d`'s `Mesh` carries them. */
type MeshArrays = Pick<ShellMesh, 'positions' | 'tris' | 'faceIDs'>;

/** One mesh as the golden set writes it: the same arrays, as plain lists. */
export type GoldenMesh = {[K in keyof MeshArrays]: number[]};

/** One raw part as handed to Manifold, after weld and snap, in union order. */
export type GoldenPart = Pick<RawPart, 'id' | 'name'> & GoldenMesh;

/** One faceID with its tag and its generating plane. */
export type GoldenFaceID = {faceID: number} & FaceTag & Plane3;

/** Decision 131's first stage: the raw parts as handed to Manifold, and every faceID's tag and plane. */
export interface RawPartsStage { faceIDs: GoldenFaceID[]; rawParts: GoldenPart[] }

/** Decision 131's second stage: Manifold's union, before cleaning, imprint and re-tag. */
export type BooleanStage = {status: ShellUnion['status']} & GoldenMesh;

/** Decision 131's third stage: the final tagged mesh, after cleaning, imprint and re-tag, which step 4 reads. */
export type UnionOutputStage = Pick<ShellUnion, 'genus'> & GoldenMesh & {triTags: PartlessTag[]};

/**
 * Journal decision 131: a fixture's union stages, so the C++ can tell a difference in the boolean from one in its
 * raw-part builder.
 */
export type UnionStages = {fixture: string} & RawPartsStage & {booleanOutput: BooleanStage; unionOutput: UnionOutputStage};

const meshRecord = (m: MeshArrays): GoldenMesh =>
  ({positions: Array.from(m.positions), tris: Array.from(m.tris), faceIDs: Array.from(m.faceIDs)});

/** Journal decision 131: a union's three stages. */
export function unionStages(fixture: string, u: ShellUnion): UnionStages {
  return {
    fixture,
    faceIDs: u.tags.table.map((t, faceID): GoldenFaceID => {
      const {n, d} = u.tags.planes[faceID];
      return {faceID, kind: t.kind, storey: t.storey, wall: t.wall, plane: t.plane, part: t.part, n: [n[0], n[1], n[2]], d};
    }),
    rawParts: u.parts.map((p): GoldenPart => ({id: p.id, name: p.name, positions: [...p.soup.positions], tris: [...p.soup.tris], faceIDs: [...p.soup.faceIDs]})),
    booleanOutput: {status: u.status, ...meshRecord(u.boolean)},
    unionOutput: {genus: u.genus, ...meshRecord(u.mesh), triTags: u.triTags.map((t): PartlessTag => ({kind: t.kind, storey: t.storey, wall: t.wall, plane: t.plane}))},
  };
}

/** The C++ replay's Cell lattice (journal decision 152): 50 cm. */
export const CPP_CELL_CM = 50;
/** The C++ replay's corner slack on its lattice, in cm. */
export const CPP_LATTICE_SLACK_CM = 1e-6;
/** The C++ replay's storey cap: a Ring's `baseStorey + storeys` at most this. */
export const CPP_MAX_STOREY = 32;

/** A replayable fixture (journal decision 152, amended). */
export const ReplayableSchema = z.strictObject({cppReplayable: z.literal(true)});
/**
 * A fixture the C++ cannot replay, and every reason, one string each (journal decision 160, N6): `readInput`'s own
 * refusals contain `'; '`, so a joined string could not be split.
 */
export const NotReplayableSchema = z.strictObject({cppReplayable: z.literal(false), reasons: z.array(z.string().min(1)).min(1)});

/** Whether the C++ can replay a fixture's input (journal decision 152, amended), and every reason it cannot. */
export type Replayability = z.output<typeof ReplayableSchema> | z.output<typeof NotReplayableSchema>;

/** A fixture a C++ port that builds rises is shown to replay (BSA.D374). */
export const RiseReplayableSchema = z.strictObject({riseReplayable: z.literal(true)});
/** A fixture a C++ port that builds rises is not shown to replay, and every reason, one string each (BSA.D374). */
export const NotRiseReplayableSchema = z.strictObject({riseReplayable: z.literal(false), riseReasons: z.array(z.string().min(1)).min(1)});

/** Whether a C++ port that builds rises is shown to replay a fixture's input (BSA.D374), and every reason it is not. */
export type RiseReplayability = z.output<typeof RiseReplayableSchema> | z.output<typeof NotRiseReplayableSchema>;

/**
 * Journal decision 152, amended: whether a fixture's `input@2` is shown to replay in the C++, a conservative subset of
 * what the C++ replay accepts, never that set exactly (journal decision 182). `true` means this prototype can show the
 * replay contains the file's runs; `false` means only that it cannot, not that the C++ refuses the file. The flag holds
 * when the document (as `writeInput` writes it, one run per side the side's whole length, which the C++ replay matches
 * by containment) has every corner on the 50 cm Cell lattice within 1e-6 cm, every `ringIndex` its array position, a
 * cell size of 50, a storey height of a whole number of Cells, and no Ring reaching past storey 32, and (journal
 * decision 158, 2) when the prototype's own `readInput` accepts it, so a fixture the wire's bounds refuse (a pitch
 * outside [7°, 75°]) is never offered to the C++ as replayable, and (journal decisions 179, finding 1, and 181, N1)
 * when every side carries exactly one run, from 0 to the side's snapped length, within `WIRE_CORNER_SNAP_CM`
 * (`isOneWholeRun`). Otherwise every reason is given, in that order: `readInput`'s refusals one reason each (journal
 * decision 160, N6), or, only when `readInput` accepts the file, the run shape's one reason (journal decision 181, B1).
 */
export const cppReplayability = (f: ShellFixture): Replayability => cppReplayabilityOf(writeInput(f));

/** The reasons `cppReplayability` gives for a document `readInput` refuses: one per refusal, every one. */
export const readInputRefusals = (errors: readonly string[]): string[] => errors.map(e => `readInput refuses it: ${e}`);

/** The reason `cppReplayability` gives for a document with a side that is not one run of its whole length. */
export const NOT_ONE_WHOLE_RUN = 'a side not one run from 0 to its length';

/** Gable rise decision 17: the reason `cppReplayability` gives for a document that builds a gable rise. */
export const BUILDS_A_RISE = 'a gable rise, which the C++ port does not build yet (gable rise decision 17)';

/** What `buildsARise` reads of a storey's planned forms: its union walls and its covered rises. */
export type RiseForms = Pick<StoreyForms, 'walls' | 'covered'>;

/**
 * Gable rise decision 17: whether any storey of `f` builds a rise. A rise reached through flush Rings has every side
 * one whole run, so `isOneWholeRun` alone would offer it as replayable; so has an all-gable wall that journal decision
 * 220 turns into a rise. Each storey is read in one of three ways (journal decision 222, L1, as ruled in decision 224):
 * - **The walls the pipeline plans from** (`forms`, `roofForms` by default, over the storey's plate Rings): the storey
 *   builds a rise where one of them carries one, or where it has a covered rise (journal decision 243, rule 3).
 * - **On a `PlanRefusal` there, the per-extent derivation alone** (`unionWallForms`, without decision 220's claimed
 *   bands); a refusal from that too reads as no rise, the refusal being `readInput`'s and the build's to report.
 * - **Any other error propagates.** Decision 220's derivation has throw sites of its own (`algorithmBSpan`, a second
 *   `buildingOf`); a document failing at one must break the export loudly, never be read as building no rise and so
 *   offered to the C++ replay.
 * `forms` is a parameter only so a test can reach each branch.
 */
export function buildsARise(f: ShellFixture, forms: (f: ShellFixture, n: number) => RiseForms = roofForms): boolean {
  return storeysOf(f).some(n => {
    const rings = plateRings(f, n);
    try {
      const planned = forms(f, n);
      return planned.walls.some(w => w.rises?.length) || planned.covered.length > 0;
    } catch (e) {
      if (!(e instanceof PlanRefusal)) throw e;
    }
    try {
      return unionWallForms(rings, ringLoops(rings)).some(w => w.rises?.length);
    } catch (e) {
      if (e instanceof PlanRefusal) return false;
      throw e;
    }
  });
}

/**
 * One file side of a document `readInput` accepts, with its length between its snapped corners (journal decision 181,
 * N1).
 */
export interface SnappedSide { side: WireSide; lengthCm: number }

/**
 * Journal decision 181, N1: every side of a document `readInput` accepts, measured as spec 16 measures it, along its
 * snapped corners. Each fixture Ring's rect is its file Ring's snapped corners, the file Ring found by its model index
 * (unique, or `readInput` refuses the file), and each compass side's file slot is the read's `sideSlots`.
 */
export function snappedSides(read: AdaptedInput): SnappedSide[] {
  return read.fixture.rings.flatMap((ring, position) => {
    const modelIndex = read.modelIndices[position];
    const file = read.input.rings.find(r => r.modelIndex === modelIndex);
    if (!file) throw new Error(`readInput's fixture Ring ${position} names model index ${modelIndex}, which its input does not hold`);
    const lines = ringSideLines(ring.rect);
    return RING_SIDES.map((c): SnappedSide => ({side: file.sides[read.sideSlots[position][c]], lengthCm: lines[c].hi - lines[c].lo}));
  });
}

/**
 * Journal decisions 179, finding 1, and 181, N1: whether a side carries exactly one run, from 0 to the side's snapped
 * length, each end within `WIRE_CORNER_SNAP_CM`. That is the run shape `writeInput` writes, and the only one this
 * prototype can show the C++ replay will contain: a lone box's plate run is its whole side, which no split run
 * contains, and the C++ plate runs are not derivable here (decision 152).
 */
export function isOneWholeRun({side, lengthCm}: SnappedSide): boolean {
  if (side.runs.length !== 1) return false;
  const [run] = side.runs;
  return Math.abs(run.startCm) <= WIRE_CORNER_SNAP_CM && Math.abs(run.endCm - lengthCm) <= WIRE_CORNER_SNAP_CM;
}

/** Whether `v` lies on the C++ replay's 50 cm Cell lattice, within `CPP_LATTICE_SLACK_CM` (journal decision 152). */
const onCellLattice = (v: number): boolean => Math.abs(v - CPP_CELL_CM * Math.round(v / CPP_CELL_CM)) <= CPP_LATTICE_SLACK_CM;

/**
 * Journal decision 152's conditions 1 to 6, shared by `cppReplayabilityOf` and `riseReplayabilityOf`: every reason the
 * document fails one, in that order, and `readInput`'s reading of it, absent where it refuses the document (its
 * refusals are then among the reasons, one each).
 */
function documentReasons(input: BuildingShellInputV2, name: string): {reasons: string[]; read?: AdaptedInput} {
  const reasons: string[] = [];
  if (!input.rings.every(r => r.corners.every(c => onCellLattice(c.x) && onCellLattice(c.y)))) reasons.push('corner off the Cell lattice');
  if (!input.rings.every((r, i) => r.ringIndex === i)) reasons.push('ringIndex not its array position');
  if (input.cellSizeCm !== CPP_CELL_CM) reasons.push(`cellSize not ${CPP_CELL_CM}`);
  if (!onCellLattice(input.storeyHeightCm)) reasons.push('storey height not a whole number of Cells');
  if (!input.rings.every(r => r.baseStorey + r.storeys <= CPP_MAX_STOREY)) reasons.push(`a Ring reaching past storey ${CPP_MAX_STOREY}`);
  // Read through JSON, as a file is: `readInput` never sees the writer's own objects.
  const read = readInput(JSON.parse(JSON.stringify(input)), name);
  if (!read.ok) return {reasons: [...reasons, ...readInputRefusals(read.errors)]};
  return {reasons, read};
}

/**
 * `cppReplayability` of an `input@2` document as written. It never throws on a malformed document (journal decision
 * 181, B1): the run shape is read only from a document `readInput` accepts, and a refused one gives its refusals alone.
 */
export function cppReplayabilityOf(input: BuildingShellInputV2): Replayability {
  const {reasons, read} = documentReasons(input, 'cppReplayability');
  if (read) {
    if (!snappedSides(read).every(isOneWholeRun)) reasons.push(NOT_ONE_WHOLE_RUN);
    if (buildsARise(read.fixture)) reasons.push(BUILDS_A_RISE);
  }
  return reasons.length ? {cppReplayable: false, reasons} : {cppReplayable: true};
}

/** BSA.D374: the reason `riseReplayability` gives for a document with a side its runs do not tile. */
export const RUNS_NOT_TILING = 'a side whose runs do not tile it from 0 to its length';

/** BSA.D374: the reason `riseReplayability` gives for a document with a run end off the Cell lattice. */
export const RUN_END_OFF_LATTICE = 'a run end off the Cell lattice';

/**
 * BSA.D374: whether a side's runs, after spec 16's snap (`snapRunSpans`), tile it from 0 to its snapped length: at least
 * one run, the first starting at 0, each later one at the previous run's end, the last ending at the length, each end
 * and junction within `WIRE_CORNER_SNAP_CM`. One whole run tiles its side (`isOneWholeRun`).
 */
export function tilesItsSide({side, lengthCm}: SnappedSide): boolean {
  if (!side.runs.length) return false;
  const spans = snapRunSpans(side.runs, lengthCm);
  const within = (v: number, at: number): boolean => Math.abs(v - at) <= WIRE_CORNER_SNAP_CM;
  return spans.every((s, k) => within(s.start, k === 0 ? 0 : spans[k - 1].end)) && within(spans[spans.length - 1].end, lengthCm);
}

/**
 * BSA.D374: whether every run end of a side, after spec 16's snap, lies on the 50 cm Cell lattice within
 * `CPP_LATTICE_SLACK_CM`, as the corners must: the C++ plate runs are whole Cells (journal decision 152), so a stretch
 * ending mid-Cell is a file the game never writes. A run's ends are measured from the side's first corner, which lies on
 * the lattice wherever condition 1 holds.
 */
export function runEndsOnLattice({side, lengthCm}: SnappedSide): boolean {
  return snapRunSpans(side.runs, lengthCm).every(s => onCellLattice(s.start) && onCellLattice(s.end));
}

/**
 * BSA.D374: whether a fixture's `input@2` is shown to replay by a C++ port that builds rises, claimed bands and
 * per-stretch settings (the port's node 13): a conservative subset, as `cppReplayability` is (journal decision 182).
 * True exactly when journal decision 152's conditions 1 to 6 hold, every side's runs tile it (`tilesItsSide`), and every
 * run end lies on the Cell lattice (`runEndsOnLattice`). `BUILDS_A_RISE` is not one of its conditions. Every fixture
 * `cppReplayability` replays, this replays too: one whole run tiles its side, and its ends are corners on the lattice.
 * The flag rests on one reading of the C++ replay (BSA.D374): each document run is one stretch, and a side's stretches
 * are its document runs, never its plate runs.
 */
export const riseReplayability = (f: ShellFixture): RiseReplayability => riseReplayabilityOf(writeInput(f));

/**
 * `riseReplayability` of an `input@2` document as written: every reason, in that order, as `cppReplayabilityOf` gives
 * them. It never throws on a malformed document (journal decision 181, B1): the run conditions are read only from a
 * document `readInput` accepts, and a refused one gives its refusals alone.
 */
export function riseReplayabilityOf(input: BuildingShellInputV2): RiseReplayability {
  const {reasons, read} = documentReasons(input, 'riseReplayability');
  if (read) {
    const sides = snappedSides(read);
    if (!sides.every(tilesItsSide)) reasons.push(RUNS_NOT_TILING);
    if (!sides.every(runEndsOnLattice)) reasons.push(RUN_END_OFF_LATTICE);
  }
  return reasons.length ? {riseReplayable: false, riseReasons: reasons} : {riseReplayable: true};
}

/** Spec decision 33's `ShellReport`, as the manifest pins it, checked against the type below. */
export const ShellReportSchema = z.strictObject({
  conflicts: z.array(z.string()),
  survivingInternal: z.number(),
  unclassifiedEdges: z.number(),
  cheeks: z.number(),
  tucks: z.number().int().nonnegative(),
  newEdgeKinds: z.array(z.enum(EDGE_KINDS)),
  newConventions: z.array(z.string()),
  droppedRings: z.array(z.number().int().nonnegative()),
  swallowed: z.array(z.strictObject({storey: z.number().int().nonnegative(), island: z.number().int().nonnegative()})),
  stranded: z.array(z.strictObject({storey: z.number().int().nonnegative()})),
  pointSinks: z.array(z.tuple([z.number(), z.number(), z.number()])),
});

/** The residue classes the golden set enrols a member of, each by its stable name (journal decision 161). */
export const LIVE_RESIDUE_CLASSES = [
  'algorithm-B Cheek',
  'sub-tolerance roof feature',
  'roof meets the floor above',
  'near-touching islands',
] as const;

/**
 * Residue classes gable rise decision 3 leaves with no member (WP-G2, journal decision 206): every case pinned to them is
 * a whole-wall gable over a contested wall, which builds as a hip with a rise. Reported as emptied, never filled with a
 * weaker case. Journal decisions 243 to 245 (WP-L2) empty two more: the covered rises cure every case pinned to the
 * Court25 throw and to the SplitCourt9 class's Unclassified Gable-Wall Edges.
 */
export const RETIRED_BY_GABLE_RISES = [
  'cleanMesh stuck cap', 'Cell outside its face fan', 'partial coplanar contact of two storeys', 'Gable-Wall edge Unclassified',
] as const;

/**
 * Journal decisions 260 to 262 (WP-C2): the residue class the drop of fully internal Rings leaves with no member. Its one
 * case, CourtyardJutSwapped, holds a Ring wholly inside another, which the solve drops; it builds as CourtyardJut does,
 * clean, and is the drop's oracle.
 */
export const RETIRED_BY_RING_DROP = ['courtyard cut collinear with a jutting wall'] as const;

/**
 * Journal decision 272 (WP-C3): the residue class the tuck pass leaves with no member. Every case pinned to the U8 class
 * is one tuck Manifold's union leaves (BSA.F87), labelled Tuck; each builds clean.
 */
export const RETIRED_BY_TUCKS = ['edge contact between opposite coplanar faces'] as const;

/**
 * Holed roof decisions 48 and 49: the residue class the holed roof leaves with no member. The class is algorithm B's
 * cut-piece overshoot, a piece built on a courtyard cut (`OffCentreCourtyard`, the s2 Court15, s7 Court38 and s13 Court13
 * rows, the Courtyard's mixed-pitch roster rows); the holed roof places no cut, so builds no cut piece, and each of
 * those cases builds clean.
 */
export const RETIRED_BY_HOLED_ROOF = ['algorithm-B cut-piece overshoot'] as const;

/**
 * Cell removal decision 52: the residue class the Cell removal leaves with no member. Every case pinned to the low-pitch
 * pocket built clean once Cells were gone: the pocket was a Cell laying's throw, and the one golden member, `G5.86h250`,
 * is a clean golden under its own name (`CELL_REMOVAL_PROMOTIONS`).
 */
export const RETIRED_BY_CELL_REMOVAL = ['low-pitch pocket'] as const;

/**
 * Every residue class the golden set records as emptied, whatever emptied it: no golden case is of one. Each keeps its
 * name in `RESIDUE_CLASS_NAMES`, so the manifest's schema still accepts it.
 */
export const RETIRED_RESIDUE_CLASSES = [...RETIRED_BY_GABLE_RISES, ...RETIRED_BY_RING_DROP, ...RETIRED_BY_TUCKS, ...RETIRED_BY_HOLED_ROOF, ...RETIRED_BY_CELL_REMOVAL] as const;

/**
 * Journal decision 161 (Info): every residue class, live and retired, by a stable name. A residue's violation strings
 * carry prototype-internal ids, so the port keys on this name instead.
 */
export const RESIDUE_CLASS_NAMES = [...LIVE_RESIDUE_CLASSES, ...RETIRED_RESIDUE_CLASSES] as const;

/** One residue class's stable name. */
export type ResidueClass = typeof RESIDUE_CLASS_NAMES[number];

/** A residue class the golden set enrols a member of. */
export type LiveResidueClass = typeof LIVE_RESIDUE_CLASSES[number];

/** A residue class no golden case is of. */
export type RetiredResidueClass = typeof RETIRED_RESIDUE_CLASSES[number];

/**
 * A genus per connected component, highest first (spec decision 32 as amended; journal decision 163, N5): one name for
 * the manifest's expected and measured genus and the tests' pinned expectations.
 */
export const GenusPerComponentSchema = z.array(z.number());

/** A genus per connected component, highest first (`GenusPerComponentSchema`). */
export type GenusPerComponent = Readonly<z.output<typeof GenusPerComponentSchema>>;

/**
 * What every manifest entry carries: the fixture's name and the genus per component its pin expects (journal decision
 * 161, finding 5: an expectation, never the shell's own genus).
 */
const EntryBaseSchema = z.strictObject({fixture: z.string().min(1), expectedGenus: GenusPerComponentSchema});

/**
 * A fixture whose build succeeded: the genus per component its union measures (decision 161, finding 5), its files and
 * its pinned report.
 */
const FilesSchema = z.strictObject({measuredGenus: GenusPerComponentSchema, shell: z.string(), union: z.string(), report: ShellReportSchema});

/**
 * A replayable fixture names its `input@2` file (journal decision 152), whether it builds or throws (decision 161,
 * finding 1), so the port can check whether its own build throws too. BSA.D374: an entry names it where either flag
 * holds.
 */
const InputSchema = z.strictObject({input: z.string()});

/**
 * BSA.D374: the three replay states an entry can be in, each with its reasons and its input where it ships one. Every
 * `cppReplayable` fixture is `riseReplayable`, so no state pairs the first true with the second false.
 * - both flags true, with its input;
 * - only `riseReplayable`, with `cppReplayable`'s reasons and its input;
 * - neither, with both flags' reasons and no input.
 */
const BothReplayableSchema = ReplayableSchema.extend(RiseReplayableSchema.shape).extend(InputSchema.shape);
const RiseOnlySchema = NotReplayableSchema.extend(RiseReplayableSchema.shape).extend(InputSchema.shape);
const NeitherReplayableSchema = NotReplayableSchema.extend(NotRiseReplayableSchema.shape);

/** One manifest entry's replay fields: its two flags, their reasons, and its input where either flag holds (BSA.D374). */
export type ReplayFields = z.output<typeof BothReplayableSchema> | z.output<typeof RiseOnlySchema> | z.output<typeof NeitherReplayableSchema>;

/**
 * Journal decision 156, F4: every entry says whether its fixture is clean, so a port reading a shell alone cannot take a
 * defect for truth. A clean build keeps every invariant against `expectedGenus`.
 */
const CleanSchema = z.strictObject({clean: z.literal(true), violations: z.tuple([])});

/** A residue's class, by its stable name (journal decision 161, Info). */
const ResidueClassSchema = z.strictObject({residueClass: z.enum(RESIDUE_CLASS_NAMES)});

/** A build that breaks an invariant: its class and exactly its violations, its enrolled defect. */
const DefectSchema = z.strictObject({clean: z.literal(false), ...ResidueClassSchema.shape, violations: z.array(z.string()).min(1)});

/** A fixture whose build throws: its class and its error, in place of its shell and union (journal decision 129). */
const RefusedSchema = z.strictObject({clean: z.literal(false), ...ResidueClassSchema.shape, error: z.string().min(1)});

/**
 * Journal decisions 129, 152, 155 (B10, N5), 156 (F4) and 161 (finding 1), and BSA.D374: one manifest entry, built on
 * its replay state, as a union of its files and outcome, clean or defective, or its error. Every entry either flag
 * replays names its input, a throwing one included.
 */
export const GoldenEntrySchema = z.union([
  EntryBaseSchema.extend(BothReplayableSchema.shape).extend(FilesSchema.shape).extend(CleanSchema.shape),
  EntryBaseSchema.extend(BothReplayableSchema.shape).extend(FilesSchema.shape).extend(DefectSchema.shape),
  EntryBaseSchema.extend(BothReplayableSchema.shape).extend(RefusedSchema.shape),
  EntryBaseSchema.extend(RiseOnlySchema.shape).extend(FilesSchema.shape).extend(CleanSchema.shape),
  EntryBaseSchema.extend(RiseOnlySchema.shape).extend(FilesSchema.shape).extend(DefectSchema.shape),
  EntryBaseSchema.extend(RiseOnlySchema.shape).extend(RefusedSchema.shape),
  EntryBaseSchema.extend(NeitherReplayableSchema.shape).extend(FilesSchema.shape).extend(CleanSchema.shape),
  EntryBaseSchema.extend(NeitherReplayableSchema.shape).extend(FilesSchema.shape).extend(DefectSchema.shape),
  EntryBaseSchema.extend(NeitherReplayableSchema.shape).extend(RefusedSchema.shape),
]);

export type GoldenEntry = z.output<typeof GoldenEntrySchema>;

/** The manifest's file name in the golden set (journal decision 129). */
export const MANIFEST_FILE = 'manifest.json';

/** The manifest's schema tag. */
export const GOLDEN_SCHEMA = 'building-shell/golden@2';

/** The manifest: every named fixture, in the golden set's order. */
export const GoldenManifestSchema = z.strictObject({schema: z.literal(GOLDEN_SCHEMA), fixtures: z.array(GoldenEntrySchema)});

export type GoldenManifest = z.output<typeof GoldenManifestSchema>;

/** Compile-time (decision 155, N5): the report schema is `ShellReport`, both ways. */
const reportMatches: [z.output<typeof ShellReportSchema>] extends [ShellReport] ? ([ShellReport] extends [z.output<typeof ShellReportSchema>] ? true : never) : never = true;
void reportMatches;

/** A golden file's text: compact JSON and a final newline, so its bytes are its hash. */
export const goldenText = (x: unknown): string => `${JSON.stringify(x)}\n`;
