// Journal decisions 129, 131, 152 and 161: the committed golden set, `golden/`, is exactly what a fresh export writes,
// byte for byte, so the commit's hash names the oracle. Each C++-replayability flag agrees with the rule, and every
// replayable input replays to its shell and union goldens, or to its error. Re-export with
// `pnpm --filter @proc-geo/building-shell golden`.
import {readFileSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {beforeAll, describe, expect, it} from 'vitest';
import {plateRings} from '../src/cover.ts';
import {PlanRefusal, errorMessage} from '../src/errors.ts';
import {UnionWall, storeyLoops, unionWallForms} from '../src/ring-forms.ts';
import {RING_SIDES, ShellFixture, fixtureByName, ring, storeysOf} from '../src/fixture.ts';
import {
  BUILDS_A_RISE, GoldenEntry, GoldenEntrySchema, GoldenManifest, GoldenManifestSchema, LIVE_RESIDUE_CLASSES, MANIFEST_FILE, NOT_ONE_WHOLE_RUN, RESIDUE_CLASS_NAMES,
  RETIRED_RESIDUE_CLASSES, RUNS_NOT_TILING, RUN_END_OFF_LATTICE, Replayability, RiseReplayability, UnionStages, buildsARise,
  cppReplayability, cppReplayabilityOf, goldenText, riseReplayability, riseReplayabilityOf, snappedSides, unionStages,
} from '../src/golden.ts';
import type {SideRun} from '../src/fixture.ts';
import {DEFAULT_RISE_FACING} from '../src/ring-forms.ts';
import {BuildingShell, buildShellDetailed} from '../src/shell.ts';
import {withFileModelIndices} from '../src/wire/dump.ts';
import {WIRE_FORMS, WiredSettings, readInput, runSettings, snapRunSpans, writeInput} from '../src/wire/input-adapter.ts';
import type {BuildingShellInputV2, WireRun, WireVec2} from '../src/wire/input-types.ts';
import {planStorey, roofForms} from '../src/storey.ts';
import {
  GOLDEN_FIXTURES, MODEL_ORDER_CONFLICTS, MODEL_ORDER_ORACLES, RESIDUE_CLASSES, RING_DROP_ORACLES, RULE_ORACLES, UNMOVED_BY_FILE_ORDER, fileReversedName,
  REFUSED_GOLDEN_CLASSES, filesOfFixture, goldenExport, goldenInput, replayFields,
} from './golden-fixtures.ts';
import {ORDER_FLAG, multiRunDocument} from './wire-round-trip-cases.ts';
import type {RunTuple} from './wire-round-trip-cases.ts';
import {throwsOutcome} from './pin-table.ts';
import {componentGenera} from './shell-invariants.ts';
import {shellFixture} from './test-builds.ts';

const GOLDEN_DIR = fileURLToPath(new URL('../golden', import.meta.url));
const committed = (name: string): string => readFileSync(path.join(GOLDEN_DIR, name), 'utf8');
const COMMITTED = readdirSync(GOLDEN_DIR).filter(n => n.endsWith('.json')).sort();
/**
 * The committed manifest, parsed against its schema (journal decision 155, N5). A malformed entry fails here, at module
 * load before any test runs, by its index: zod names the path, `fixtures.<index>`, not the fixture (decision 160, N5).
 */
const MANIFEST: GoldenManifest = GoldenManifestSchema.parse(JSON.parse(committed(MANIFEST_FILE)));

/** A replayable manifest entry, which names its input whether it builds or throws (journal decision 161, finding 1). */
type ReplayableEntry = Extract<GoldenEntry, {cppReplayable: true}>;

/** Narrows a manifest entry to a replayable one (journal decision 163, N4: a type predicate in place of casts). */
const isReplayableEntry = (e: GoldenEntry): e is ReplayableEntry => e.cppReplayable;

describe('the golden set (journal decisions 129 and 131): a fresh export is the committed bytes', () => {
  // The export is built in this block only, so no other test of the file waits on it. Its `beforeAll` builds every golden fixture, an aggregate over many
  // builds, so it keeps its own timeout past Vitest's 5 s (BSA.D440). A fixture it refuses (`goldenBuilt` throws) is one
  // red test of its own, keeps its committed files and entry in the export (`goldenExport`, BSA.D450), and every other fixture is still compared.
  describe('a fresh export', () => {
    const refusals = new Map<string, string>();
    let fresh = new Map<string, string>();
    beforeAll(async () => {
      const exported = await goldenExport(name => (COMMITTED.includes(name) ? committed(name) : undefined));
      for (const {fixture, error} of exported.refusals) refusals.set(fixture, error);
      fresh = exported.files;
    }, 300_000);

    it.each(GOLDEN_FIXTURES.map(g => g.fixture.name))('%s: is written, and refused by nothing', name => {
      expect(refusals.get(name)).toBeUndefined();
    });

    it('holds exactly the files a fresh export writes', () => {
      expect(COMMITTED).toEqual([...fresh.keys()].sort());
    });

    // A refused golden keeps its committed files (`keptGolden`), so its fresh bytes are its committed bytes whatever the code does: those files are held to no
    // comparison (BSA.D461, F7 and F17), and the red that stands for each is its "refused by nothing" test above.
    const refusedFiles = new Set(Object.keys(REFUSED_GOLDEN_CLASSES).flatMap(filesOfFixture));

    it.each(COMMITTED.filter(name => !refusedFiles.has(name)))('%s: is byte-identical to a fresh export', name => {
      expect(committed(name) === fresh.get(name), `${name} differs from a fresh export: re-export, and say why it moved`).toBe(true);
    });

    // A name left in `REFUSED_GOLDEN_CLASSES` after its fixture is cured would hold its files out of the comparison above for good (BSA.D463, S-F6): each is refused, or its
    // committed files are what a fresh export writes. The refusal's own red stands in the "refused by nothing" test, so a cured fixture is no red here.
    it.each(Object.keys(REFUSED_GOLDEN_CLASSES))('%s: is refused, or its committed files are what a fresh export writes', name => {
      const differing = refusals.has(name) ? [] : filesOfFixture(name).filter(file => COMMITTED.includes(file) && committed(file) !== fresh.get(file));
      expect(differing, `${name} is no longer refused, so its files are compared: re-export, and drop it from REFUSED_GOLDEN_CLASSES`).toEqual([]);
    });
  });

  // BSA.D461, F24: the writer's refusal path reads the committed manifest, and a committed manifest that is no JSON must not take the refusals already found with it.
  describe('the writer\'s refusal path', () => {
    const refused = GOLDEN_FIXTURES.filter(g => g.fixture.name in REFUSED_GOLDEN_CLASSES);

    it('reports every refused golden, each with the named error, where the committed manifest is no JSON', async () => {
      const exported = await goldenExport(name => (name === MANIFEST_FILE ? '{"fixtures": [' : undefined), refused);
      expect(exported.refusals.map(r => r.fixture)).toEqual(refused.map(g => g.fixture.name));
      expect(refused.length).toBeGreaterThan(0);
      for (const {error} of exported.refusals) expect(error).toContain(`its committed golden could not be kept: the committed manifest ${MANIFEST_FILE} is no JSON`);
    });
  });

  // Each entry holds its files or its error, never both and never neither: the schema's union, parsed above.
  it('names every golden fixture once', () => {
    expect(MANIFEST.fixtures.map(e => e.fixture)).toEqual(GOLDEN_FIXTURES.map(g => g.fixture.name));
  });

  it('refuses a manifest entry that holds both its files and an error (journal decision 155, B10)', () => {
    const built = MANIFEST.fixtures.find(e => 'shell' in e);
    expect(built).toBeDefined();
    expect(GoldenEntrySchema.safeParse({...built, error: 'a build error'}).success).toBe(false);
    expect(GoldenEntrySchema.safeParse(built).success).toBe(true);
  });

  // The gate (journal decision 161, finding 1): the schema member that let a replayable residue that throws go without
  // its input is gone, so the port can always check whether its own build throws too.
  it('refuses a replayable entry without its input, whether it builds or throws (journal decision 161, finding 1)', () => {
    const replayable = MANIFEST.fixtures.filter(isReplayableEntry);
    const throwing = replayable.filter(e => 'error' in e);
    // WP-G2 (gable rise decision 3, journal decision 206) cured Court25Seed1h250, SplitCourt10Seed2h250 and
    // Court35Seed11h250; the Court25 class's one member left, Court25Seed1h263, is not replayable (its storey height).
    // Journal decisions 243 to 245 (WP-L2): U8Seed6h300, the last, now builds a covered rise, so it is not replayable either,
    // and no golden is a replayable throw. The schema's gate is still held by the built entry below.
    expect(throwing.map(e => e.fixture)).toEqual([]);
    const built = replayable.find(e => 'shell' in e);
    expect(built).toBeDefined();
    for (const e of [...throwing, ...(built ? [built] : [])]) {
      expect(e.input).toBe(`${e.fixture}.input.json`);
      const {input: _, ...bare} = e;
      expect(GoldenEntrySchema.safeParse(e).success).toBe(true);
      expect(GoldenEntrySchema.safeParse(bare).success).toBe(false);
    }
  });

  // BSA.D473: an entry names its input exactly when either flag holds, and no entry is cppReplayable without being
  // riseReplayable.
  it('refuses a riseReplayable entry without its input, an input on an entry neither flag replays, and cppReplayable without riseReplayable (BSA.D473)', () => {
    const riseOnly = MANIFEST.fixtures.find(e => !e.cppReplayable && e.riseReplayable);
    const neither = MANIFEST.fixtures.find(e => !e.riseReplayable);
    const both = MANIFEST.fixtures.find(isReplayableEntry);
    if (!riseOnly || !('input' in riseOnly) || !neither || !both) throw new Error('the manifest holds no entry of each replay state');
    const {input: _, ...bare} = riseOnly;
    expect(GoldenEntrySchema.safeParse(riseOnly).success).toBe(true);
    expect(GoldenEntrySchema.safeParse(bare).success).toBe(false);
    expect(GoldenEntrySchema.safeParse({...neither, input: `${neither.fixture}.input.json`}).success).toBe(false);
    expect(GoldenEntrySchema.safeParse({...both, riseReplayable: false, riseReasons: [RUN_END_OFF_LATTICE]}).success).toBe(false);
    const {riseReplayable: _r, ...flagless} = both;
    expect(GoldenEntrySchema.safeParse(flagless).success).toBe(false);
  });
});

describe("the golden additions: decisions 156's F3 and 161's rule oracles, and 156's F4 residue classes", () => {
  const entry = (name: string) => MANIFEST.fixtures.find(e => e.fixture === name);
  const oracle = (name: string) => {
    const g = RULE_ORACLES.find(x => x.fixture.name === name);
    if (!g) throw new Error(`no oracle ${name}`);
    return g.fixture;
  };
  /** An oracle's island at storey 0: its hole count, and the pitches, in degrees, of every wall of its hole. */
  const holeOf = (f: ShellFixture): [number, number[]] => {
    const [comp] = planStorey(f, 0).building.comps;
    return [comp.holes.length, [...new Set(comp.walls.filter(w => w.loop === 1).map(w => Math.round((Math.atan(w.tan) * 180) / Math.PI)))].sort((p, q) => p - q)];
  };

  // Gable rise decision 17 (WP-G2): an oracle whose fixture builds a rise is clean and exported, not yet replayable.
  // Restored by node 9's closing pass (BSA.D326): it was deleted with the cut's tests, and was never about the cut.
  it.each(RULE_ORACLES.map(g => [g.fixture.name, g] as const))('%s: a clean oracle with its files, replayable unless it builds a rise', (name, g) => {
    if (buildsARise(g.fixture)) {
      expect(entry(name)).toMatchObject({clean: true, cppReplayable: false, violations: []});
      const e = entry(name);
      expect(e && 'reasons' in e && e.reasons).toContain(BUILDS_A_RISE);
    } else {
      expect(entry(name)).toMatchObject({clean: true, cppReplayable: true, violations: [], input: `${name}.input.json`});
    }
  });

  // Holed roof decision 52: the free cut's oracles become clean-golden checks. Each split-band courtyard is one island
  // roofed by its outline and its hole, every hole wall at its own pitch, and its entry is clean.
  it.each([['SplitBandMixedPitch', [45, 60]], ['SplitBand45', [45]], ['SplitBandAllGable75', [75]]] as const)('%s is one island with its hole, roofed clean', (name, degs) => {
    expect(holeOf(oracle(name))).toEqual([1, degs]);
    expect(entry(name)).toMatchObject({clean: true, violations: [], expectedGenus: [1], measuredGenus: [1]});
  });

  it('SplitBandAllGable75 is gabled on every side', () => {
    const f = oracle('SplitBandAllGable75');
    expect(f.rings.every(r => RING_SIDES.every(s => r.sides?.[s]?.form === 'gable'))).toBe(true);
  });

  // Decision 161, finding 3: the committed shell names the document's own Rings and sides, not the fixture's positions or
  // compass order. Ring 0 of the L is model index 7, written from its corner 1, so its W gable (compass 3) is its side 2.
  it("AsymmetricLScrambled: its document starts each Ring at another corner under sparse model indices, and its shell names the file's own sides", () => {
    const doc = JSON.parse(committed('AsymmetricLScrambled.input.json')) as BuildingShellInputV2;
    expect(doc.rings.map(r => [r.ringIndex, r.modelIndex, r.corners[0]])).toEqual([[0, 7, {x: 1000, y: 0}], [1, 20, {x: 1000, y: 800}]]);
    const shell = JSON.parse(committed('AsymmetricLScrambled.json')) as BuildingShell;
    expect(shell.faces.filter(x => x.tag.kind === 'Gable').map(x => x.sources)).toEqual([[{ringModelIndex: 7, side: 2}]]);
    const models = new Set(shell.faces.flatMap(x => x.sources.map(s => s.ringModelIndex)));
    expect([...models].sort((a, b) => a - b)).toEqual([7, 20]);
  });

  // Decision 164, finding 1: an island with hips and a gable steeper than every hip, so a hip-first rule moves it.
  // WP-G2 (journal decision 206): every Ring side on the x = 0 wall is gabled, so under gable rise decision 3 the wall is
  // still one whole-wall gable, and no rise is built.
  it("SB400-600B100S500g60r024: its whole x = 0 wall a gable at 60° over hips at 30°, one island with its hole", () => {
    const f = oracle('SB400-600B100S500g60r024');
    for (const k of [0, 2, 4]) expect(f.rings[k].sides?.W).toEqual({form: 'gable', deg: 60});
    expect(f.rings.every(r => r.defaultDeg === 30)).toBe(true);
    const x0 = planStorey(f, 0);
    expect(x0.building.walls.filter(w => w.a.x === 0 && w.b.x === 0).map(w => w.form)).toEqual(['gable', 'gable', 'gable']);
    expect(x0.rises).toBeUndefined();
    expect(holeOf(f)[0]).toBe(1);
  });

  // Journal decisions 260 to 262 (WP-C2): the drop's oracle ships its whole input, the dropped Ring in it, and its
  // manifest report and shell file both name the dropped Ring.
  it.each(RING_DROP_ORACLES.map(g => [g.fixture.name, g] as const))('%s: a clean, replayable oracle whose input keeps the Ring its report drops', (name, g) => {
    expect(entry(name)).toMatchObject({clean: true, cppReplayable: true, violations: [], input: `${name}.input.json`, report: {droppedRings: [1]}});
    const doc = JSON.parse(committed(`${name}.input.json`)) as BuildingShellInputV2;
    expect(doc.rings).toHaveLength(g.fixture.rings.length);
    expect((JSON.parse(committed(`${name}.json`)) as BuildingShell).report.droppedRings).toEqual([1]);
  });

  // BandPitchConflict's two bands are one rectangle, so the later goes. Read from a document under sparse model indices,
  // the report names the file's own: fixture Ring 1 is model index 20, in the shell file and the manifest alike.
  it('BandPitchConflictFileReversed: its report names the dropped band by the file\'s own model index', () => {
    const name = fileReversedName('BandPitchConflict');
    expect(entry(name)).toMatchObject({report: {droppedRings: [20]}});
    expect((JSON.parse(committed(`${name}.json`)) as BuildingShell).report.droppedRings).toEqual([20]);
    expect(entry('BandPitchConflict')).toMatchObject({report: {droppedRings: [1]}});
  });

  it.each(RESIDUE_CLASSES.map(g => g.fixture.name))('%s: not clean, carrying its violations or its error', name => {
    const e = entry(name);
    expect(e?.clean).toBe(false);
    expect(e && ('error' in e ? e.error : e.violations.join('\n')).length).toBeGreaterThan(0);
  });
});

/**
 * Journal decisions 164, finding 2, and 165: the model-order oracle. Each `*FileReversed` document lists its Rings in
 * reverse model order, and a reading that keys the conflict rule on file position builds every one differently but
 * those of `UNMOVED_BY_FILE_ORDER`, measured. Since WP3.9 that list is empty and all eight move: BandPitchConflict,
 * redesigned (decision 167, finding 4), contests the hole's S wall, so its reversal moves the wall and the cut that
 * takes its pitch. Before, its only shared wall, x = 1000, was hipped at 30° by all three Rings on it, and the
 * reversal could not show.
 */
describe('the model-order oracle (journal decision 164, finding 2)', () => {
  // The document is the oracle's own, read from its golden fixture: one neither flag replays ships no input file (gable
  // rise decision 17, BSA.D473), but its document is still the one its shell was read from.
  it.each(MODEL_ORDER_CONFLICTS.map(fileReversedName))('%s: its document lists the Rings in reverse model order, each ringIndex its position, and is flagged', name => {
    const g = MODEL_ORDER_ORACLES.find(x => x.fixture.name === name);
    if (!g?.file) throw new Error(`${name} is not read from a document`);
    const doc = g.file.document;
    const e = MANIFEST.fixtures.find(x => x.fixture === name);
    if (e && 'input' in e) expect(JSON.parse(committed(e.input))).toEqual(doc);
    const models = doc.rings.map(r => r.modelIndex);
    expect(models.length).toBeGreaterThan(1);
    expect(models.every((m, i) => i === 0 || m < models[i - 1])).toBe(true);
    expect(doc.rings.map(r => r.ringIndex)).toEqual(models.map((_, i) => i));
    const read = readInput(doc, name);
    if (!read.ok) throw new Error(read.errors.join('; '));
    expect(read.report.flags).toHaveLength(1);
    expect(read.report.flags[0]).toMatch(ORDER_FLAG);
  });

  it('a reading that orders the Rings by file position moves every shell but those of UNMOVED_BY_FILE_ORDER', async () => {
    const moved: string[] = [];
    for (const g of MODEL_ORDER_ORACLES) {
      if (!g.file) throw new Error(`${g.fixture.name} is not read from a document`);
      const {read} = g.file;
      // The file lists the Rings in reverse model order, so file order is the read fixture's reversed.
      const fileOrder: ShellFixture = {...read.fixture, rings: [...read.fixture.rings].reverse()};
      const b = await buildShellDetailed(fileOrder);
      const shell = withFileModelIndices(b.shell, {modelIndices: [...read.modelIndices].reverse(), sideSlots: [...read.sideSlots].reverse()});
      if (goldenText(shell) !== committed(`${g.fixture.name}.json`)) moved.push(g.fixture.name);
    }
    expect(moved).toEqual(MODEL_ORDER_CONFLICTS.filter(n => !UNMOVED_BY_FILE_ORDER.includes(n)).map(fileReversedName));
  }, 120_000);
});

describe("the manifest's residue classes and genus (journal decision 161, finding 5 and Info)", () => {
  it.each(GOLDEN_FIXTURES.map(g => [g.fixture.name, g] as const))('%s: carries its residue class exactly when it is a residue', (name, g) => {
    const e = MANIFEST.fixtures.find(x => x.fixture === name);
    expect(e && ('residueClass' in e ? e.residueClass : undefined)).toEqual(g.clean ? undefined : g.residueClass);
  });

  // WP-G2 (journal decision 206): every class but those gable rise decision 3 emptied, which no golden may claim; WP-C2
  // (journal decisions 260 to 262) empties one more, by dropping fully internal Rings.
  it('every residue class is represented but those emptied, and every class is a stable name with no prototype id in it', () => {
    const classes = new Set(MANIFEST.fixtures.flatMap(e => ('residueClass' in e ? [e.residueClass] : [])));
    expect([...classes].sort()).toEqual([...LIVE_RESIDUE_CLASSES].sort());
    for (const c of RETIRED_RESIDUE_CLASSES) expect(RESIDUE_CLASS_NAMES).toContain(c);
    for (const c of RETIRED_RESIDUE_CLASSES) expect(LIVE_RESIDUE_CLASSES).not.toContain(c);
  });

  // The pin's genus is an expectation: a port must not read it as the shell's own (finding 5).
  it.each(MANIFEST.fixtures.flatMap(e => ('measuredGenus' in e ? [[e.fixture, e] as const] : [])))('%s: its measured genus is its union output\'s, and a clean entry measures what it expects', (name, e) => {
    const u = JSON.parse(committed(`${name}.union.json`)) as UnionStages;
    expect(e.measuredGenus).toEqual(componentGenera({tris: Uint32Array.from(u.unionOutput.tris)}));
    if (e.clean) expect(e.measuredGenus).toEqual(e.expectedGenus);
  });
});

/**
 * Journal decision 158, 3: every golden fixture's manifest outcome is its robustness pin, verbatim: a residue's
 * violations, or `throws: ` and its error, as the sweeps measure it (located signatures included), and a fixture with no
 * pin clean. An edited pin, or a manifest entry that disagrees with its pin, fails here.
 */
describe('the tie between the manifest and the robustness pins (journal decision 158, 3)', () => {
  it.each(GOLDEN_FIXTURES.map(g => [g.fixture.name, g] as const))('%s: its manifest outcome is its pin', (name, g) => {
    const e = MANIFEST.fixtures.find(x => x.fixture === name);
    const outcome = e && ('error' in e ? [throwsOutcome(e.error)] : e.violations);
    expect(outcome).toEqual(g.clean ? [] : g.pin);
    expect(e?.clean).toBe(g.clean);
  });
});

describe('C++ replayability (journal decision 152, amended)', () => {
  /**
   * The rule restated: every reason a fixture's input is not replayable, in the rule's order. The reader's refusals
   * stand alone: the run shape is read only when it accepts (decision 181, B1).
   */
  function reasons(w: BuildingShellInputV2): string[] {
    const refusals = readBack(w);
    return [...fileConditions(w), ...(refusals.length ? refusals : [...runShape(w), ...rises(w)])];
  }

  /** On the 50 cm lattice within 1e-6 cm. */
  const on = (v: number): boolean => Math.abs(v - 50 * Math.round(v / 50)) <= 1e-6;

  /** Conditions 1 to 5, read from the file as written, every one whatever the reader makes of it. */
  function fileConditions(w: BuildingShellInputV2): string[] {
    return [
      ...(w.rings.every(r => r.corners.every(c => on(c.x) && on(c.y))) ? [] : ['corner off the Cell lattice']),
      ...(w.rings.every((r, i) => r.ringIndex === i) ? [] : ['ringIndex not its array position']),
      ...(w.cellSizeCm === 50 ? [] : ['cellSize not 50']),
      ...(on(w.storeyHeightCm) ? [] : ['storey height not a whole number of Cells']),
      ...(w.rings.every(r => r.baseStorey + r.storeys <= 32) ? [] : ['a Ring reaching past storey 32']),
    ];
  }

  /**
   * Gable rise decision 17 (WP-G2): a document whose fixture builds a rise on any storey is not yet replayable, the rule
   * restated from the pipeline's own derivation of each storey's union walls, journal decision 220's rises included, and
   * its covered rises (journal decision 243, rule 3).
   */
  function rises(w: BuildingShellInputV2): string[] {
    const r = readInput(JSON.parse(JSON.stringify(w)), 'rises');
    if (!r.ok) return [];
    // Journal decisions 222 (L1) and 224: only a PlanRefusal falls back, to the per-extent derivation, whose own refusal
    // reads as no rise. Nothing else is caught here, so an unexpected error fails this test as it fails the export.
    const any = storeysOf(r.fixture).some(n => {
      const rings = plateRings(r.fixture, n);
      let walls: readonly UnionWall[];
      try {
        const forms = roofForms(r.fixture, n);
        if (forms.covered.length) return true;
        walls = forms.walls;
      } catch (e) {
        if (!(e instanceof PlanRefusal)) throw e;
        try { walls = unionWallForms(rings, storeyLoops(rings.map(x => x.ring.rect))); } catch (e2) { if (e2 instanceof PlanRefusal) return false; throw e2; }
      }
      return walls.some(x => (x.rises ?? []).length > 0);
    });
    return any ? ['a gable rise, which the C++ port does not build yet (gable rise decision 17)'] : [];
  }

  /**
   * Decisions 179, finding 1, and 181 (B1, N1): the run-shape condition, read only on a document the reader accepts.
   * Side `j` carries exactly one run, from 0 to the length between its corners snapped to the 1/1024 cm grid, each end
   * within the wire's 1e-6 cm slack.
   */
  function runShape(w: BuildingShellInputV2): string[] {
    const snap = (v: number): number => Math.round(v * 1024) / 1024;
    const oneWholeRun = (corners: readonly WireVec2[], j: number, runs: readonly WireRun[]): boolean => {
      const a = corners[j], b = corners[(j + 1) % corners.length];
      const length = Math.abs(snap(b.x) - snap(a.x)) + Math.abs(snap(b.y) - snap(a.y));
      return runs.length === 1 && Math.abs(runs[0].startCm) <= 1e-6 && Math.abs(runs[0].endCm - length) <= 1e-6;
    };
    return w.rings.every(r => r.sides.every((s, j) => oneWholeRun(r.corners, j, s.runs))) ? [] : ['a side not one run from 0 to its length'];
  }

  /** Decision 158, 2's condition: the prototype's own reader accepts the written file, or each refusal is a reason. */
  function readBack(w: BuildingShellInputV2): string[] {
    const r = readInput(JSON.parse(JSON.stringify(w)), 'readBack');
    return r.ok ? [] : r.errors.map(x => `readInput refuses it: ${x}`);
  }

  /**
   * BSA.D473, restated: every reason a fixture's input is not rise-replayable, in the rule's order. Conditions 1 to 6
   * are `reasons`' own; on a document the reader accepts, each side's runs, snapped by spec 16's order along the side's
   * snapped length, must tile it from 0 to that length, and every run end must lie on the 50 cm lattice within 1e-6 cm.
   */
  function riseReasons(w: BuildingShellInputV2): string[] {
    const refusals = readBack(w);
    if (refusals.length) return [...fileConditions(w), ...refusals];
    const snap = (v: number): number => Math.round(v * 1024) / 1024;
    const spansOf = (corners: readonly WireVec2[], j: number, runs: readonly WireRun[]): {length: number; spans: {start: number; end: number}[]} => {
      const a = corners[j], b = corners[(j + 1) % corners.length];
      const length = Math.abs(snap(b.x) - snap(a.x)) + Math.abs(snap(b.y) - snap(a.y));
      return {length, spans: snapRunSpans(runs, length)};
    };
    const sides = w.rings.flatMap(r => r.sides.map((s, j) => spansOf(r.corners, j, s.runs)));
    const tiles = sides.every(({length, spans}) => spans.length > 0 && spans.every((s, k) => Math.abs(s.start - (k ? spans[k - 1].end : 0)) <= 1e-6) && Math.abs(spans[spans.length - 1].end - length) <= 1e-6);
    const lattice = sides.every(({spans}) => spans.every(s => on(s.start) && on(s.end)));
    return [...fileConditions(w), ...(tiles ? [] : [RUNS_NOT_TILING]), ...(lattice ? [] : [RUN_END_OFF_LATTICE])];
  }

  // Decision 161, finding 1, and BSA.D473: an input is written, whether its fixture builds or throws, exactly when
  // either flag holds.
  it.each(GOLDEN_FIXTURES.map(g => [g.fixture.name, g] as const))('%s: both flags and their reasons agree with the rules, and its input is written exactly when either holds', (name, g) => {
    const e = MANIFEST.fixtures.find(x => x.fixture === name);
    const why = reasons(goldenInput(g)), riseWhy = riseReasons(goldenInput(g));
    expect(e && {
      cppReplayable: e.cppReplayable, reasons: 'reasons' in e ? e.reasons : undefined,
      riseReplayable: e.riseReplayable, riseReasons: 'riseReasons' in e ? e.riseReasons : undefined, input: 'input' in e ? e.input : undefined,
    }).toEqual({
      cppReplayable: !why.length, reasons: why.length ? why : undefined,
      riseReplayable: !riseWhy.length, riseReasons: riseWhy.length ? riseWhy : undefined,
      input: why.length && riseWhy.length ? undefined : `${name}.input.json`,
    });
    if (!why.length || !riseWhy.length) expect(committed(`${name}.input.json`)).toBe(goldenText(goldenInput(g)));
  });

  it('refuses each condition by its own reason', () => {
    const box = (rect: [number, number, number, number], storeys = 1): ShellFixture['rings'][number] => ring(rect, 0, storeys, 45);
    expect(cppReplayability(shellFixture('OnLattice', [box([0, 0, 500, 400])]))).toEqual({cppReplayable: true});
    expect(cppReplayability(shellFixture('OffLattice', [box([0, 0, 510, 400])]))).toEqual({cppReplayable: false, reasons: ['corner off the Cell lattice']});
    expect(cppReplayability({...shellFixture('Cell100', [box([0, 0, 500, 400])]), cellSize: 100})).toEqual({cppReplayable: false, reasons: ['cellSize not 50']});
    expect(cppReplayability(shellFixture('Storey263', [box([0, 0, 500, 400])], 263))).toEqual({cppReplayable: false, reasons: ['storey height not a whole number of Cells']});
    expect(cppReplayability(shellFixture('Storey300', [box([0, 0, 500, 400])], 300))).toEqual({cppReplayable: true});
    expect(cppReplayability(shellFixture('Tall', [box([0, 0, 500, 400], 33)]))).toEqual({cppReplayable: false, reasons: ['a Ring reaching past storey 32']});
    expect(cppReplayability(shellFixture('Tall32', [box([0, 0, 500, 400], 32)]))).toEqual({cppReplayable: true});
    // Gable rise decision 17: a gabled Ring flush beside a hipped one builds a rise, with every side one whole run.
    expect(cppReplayability(fixtureByName('FlushRingConflict'))).toEqual({cppReplayable: false, reasons: [BUILDS_A_RISE]});
    const misIndexed = writeInput(shellFixture('Two', [box([0, 0, 500, 400]), box([500, 0, 1000, 400])]));
    misIndexed.rings[0].ringIndex = 1;
    misIndexed.rings[1].ringIndex = 0;
    expect(cppReplayabilityOf(misIndexed)).toEqual({cppReplayable: false, reasons: ['ringIndex not its array position', ...readBack(misIndexed)]});
    expect(readBack(misIndexed)).toHaveLength(2);
    const steep = cppReplayability(shellFixture('Pitch80', [ring([0, 0, 500, 400], 0, 1, 80)]));
    expect(steep.cppReplayable).toBe(false);
    expect('reasons' in steep && steep.reasons).toHaveLength(4);
    for (const r of 'reasons' in steep ? steep.reasons : []) expect(r).toMatch(/^readInput refuses it: Ring 0 \(model index 0\) side \d run 0 .*outside \[7, 75\]/);
  });

  /** The seventh condition's one reason, as `cppReplayabilityOf` gives it alone. */
  const notWhole: Replayability = {cppReplayable: false, reasons: [NOT_ONE_WHOLE_RUN]};

  /** The 500 by 400 box hipped at 45°, as `writeInput` writes it, its side 0 (S) holding `runs` as written. */
  const withSide0 = (runs: readonly RunTuple[]): BuildingShellInputV2 => {
    const w = writeInput(shellFixture('Box', [ring([0, 0, 500, 400], 0, 1, 45)]));
    const [whole] = w.rings[0].sides[0].runs;
    w.rings[0].sides[0].runs = runs.map(([startCm, endCm]) => ({...whole, startCm, endCm}));
    return w;
  };

  /** One run shape the seventh condition refuses on side 0 of `withSide0`'s box, by name. */
  interface RunShapeCase { name: string; runs: readonly RunTuple[] }

  /** Decision 179, finding 1: run shapes `readInput` accepts that are not one run from 0 to the side's length, 500. */
  const NOT_WHOLE_CASES: readonly RunShapeCase[] = [
    {name: 'two runs meeting at 250', runs: [[0, 250], [250, 500]]},
    {name: 'an end 2e-6 short of the length, beyond the slack', runs: [[0, 500 - 2e-6]]},
    {name: 'a start 2e-6 past 0, beyond the slack', runs: [[2e-6, 500]]},
    {name: 'a run stopping at 450', runs: [[0, 450]]},
    {name: 'a run starting at 50', runs: [[50, 500]]},
  ];

  // Decision 179, finding 1: the seventh condition. Each document here is one `readInput` accepts, so the run shape is
  // its only reason; within the slack of 0 and of the side's length, one run is replayable.
  it('replays one run from 0 to its length, within the slack, and refuses the multi-run document by the run shape alone', () => {
    expect(readBack(multiRunDocument())).toEqual([]);
    expect(cppReplayabilityOf(multiRunDocument())).toEqual(notWhole);
    expect(cppReplayabilityOf(withSide0([[0, 500]]))).toEqual({cppReplayable: true});
    expect(cppReplayabilityOf(withSide0([[-4e-7, 500 + 3e-7]]))).toEqual({cppReplayable: true});
  });

  it.each(NOT_WHOLE_CASES)('refuses a side that is not one run from 0 to its length by its own reason: $name', ({runs}) => {
    expect(readBack(withSide0(runs))).toEqual([]);
    expect(cppReplayabilityOf(withSide0(runs))).toEqual(notWhole);
  });

  // Decision 181, B1: a Ring of three corners is malformed. `readInput` refuses it, so its refusals stand alone, and
  // the run shape, which reads a side's two corners, is never read.
  it('gives a three-corner Ring the reader\'s refusals alone, and never throws (decision 181, B1)', () => {
    const w = withSide0([[0, 500]]);
    w.rings[0].corners.pop();
    const refusals = readBack(w);
    expect(refusals.length).toBeGreaterThan(0);
    expect(() => cppReplayabilityOf(w)).not.toThrow();
    expect(cppReplayabilityOf(w)).toEqual({cppReplayable: false, reasons: refusals});
  });

  // Decision 181, N1: the run shape is measured along the snapped corners, as spec 16 measures it. Side 0's corners lie
  // 9e-7 cm off the grid, inward at both ends, so its length as written falls 1.8e-6 cm short of its snapped 500, beyond
  // the slack. A run ending at the snapped length is one whole run; one ending at the length as written is not.
  it('measures a side against its snapped length, not its corners as written (decision 181, N1)', () => {
    const offGrid = (runs: readonly RunTuple[]): BuildingShellInputV2 => {
      const w = withSide0(runs);
      const [c0, c1] = w.rings[0].corners;
      c0.x = 9e-7;
      c1.x = 500 - 9e-7;
      return w;
    };
    const asWritten = (500 - 9e-7) - 9e-7;
    expect(500 - asWritten).toBeGreaterThan(1e-6);
    expect(readBack(offGrid([[0, 500]]))).toEqual([]);
    expect(readBack(offGrid([[0, asWritten]]))).toEqual([]);
    expect(cppReplayabilityOf(offGrid([[0, 500]]))).toEqual({cppReplayable: true});
    expect(cppReplayabilityOf(offGrid([[0, asWritten]]))).toEqual(notWhole);
  });

  // Decision 160, N6: `readInput`'s own refusals contain '; ', so each is a reason of its own and none is joined.
  it('G5.86h250 is not replayable: its 5.86° pitch is outside the wire\'s bounds, so our own reader refuses it, one reason per run (decisions 158, 2, and 160, N6)', () => {
    const e = MANIFEST.fixtures.find(x => x.fixture === 'G5.86h250');
    const why = e && e.cppReplayable === false ? e.reasons : [];
    expect(why).toHaveLength(4);
    for (const r of why) expect(r).toMatch(/^readInput refuses it: Ring 0 \(model index 0\) side \d run 0 is solved \w+ at 5\.86 degrees, outside \[7, 75\] \(journal decisions 143, 144 and 153\)$/);
  });

  /** The rise flag's own reasons, as `riseReplayabilityOf` gives them. */
  const notRise = (...riseReasons: string[]): RiseReplayability => ({riseReplayable: false, riseReasons});

  /** BSA.D473: run shapes on side 0 of `withSide0`'s box, length 500, and what the rise flag makes of each. */
  const RISE_RUN_CASES: readonly (RunShapeCase & {rise: RiseReplayability})[] = [
    {name: 'one whole run', runs: [[0, 500]], rise: {riseReplayable: true}},
    {name: 'two runs meeting at 250, a Cell boundary', runs: [[0, 250], [250, 500]], rise: {riseReplayable: true}},
    {name: 'three runs meeting at 100 and 400', runs: [[0, 100], [100, 400], [400, 500]], rise: {riseReplayable: true}},
    {name: 'a junction 5e-7 apart, within the slack', runs: [[0, 250 + 5e-7], [250, 500]], rise: {riseReplayable: true}},
    {name: 'ends within the slack of 0 and of the length', runs: [[-4e-7, 250], [250, 500 + 3e-7]], rise: {riseReplayable: true}},
    {name: 'two runs meeting at 225, mid-Cell', runs: [[0, 225], [225, 500]], rise: notRise(RUN_END_OFF_LATTICE)},
    {name: 'a gap between 200 and 250', runs: [[0, 200], [250, 500]], rise: notRise(RUNS_NOT_TILING)},
    {name: 'a run stopping at 450', runs: [[0, 450]], rise: notRise(RUNS_NOT_TILING)},
    {name: 'a run starting at 50', runs: [[50, 500]], rise: notRise(RUNS_NOT_TILING)},
    {name: 'a gap between 220 and 230', runs: [[0, 220], [230, 500]], rise: notRise(RUNS_NOT_TILING, RUN_END_OFF_LATTICE)},
    {name: 'an end 2e-6 short of the length, beyond both slacks', runs: [[0, 500 - 2e-6]], rise: notRise(RUNS_NOT_TILING, RUN_END_OFF_LATTICE)},
  ];

  // BSA.D473: each document here is one `readInput` accepts, so the run conditions are its only reasons, every one, in
  // the rule's order. The base flag's verdict on each is unchanged: only one whole run replays.
  it.each(RISE_RUN_CASES)('rise replayability of side 0 holding $name', ({name, runs, rise}) => {
    expect(readBack(withSide0(runs))).toEqual([]);
    expect(riseReplayabilityOf(withSide0(runs))).toEqual(rise);
    expect(cppReplayabilityOf(withSide0(runs))).toEqual(name === 'one whole run' ? {cppReplayable: true} : notWhole);
  });

  it('gives the rise flag conditions 1 to 6 by their own reasons, in order, and a rise no reason (BSA.D473)', () => {
    const box = (rect: [number, number, number, number], storeys = 1): ShellFixture['rings'][number] => ring(rect, 0, storeys, 45);
    expect(riseReplayability(shellFixture('OnLattice', [box([0, 0, 500, 400])]))).toEqual({riseReplayable: true});
    // A corner off the lattice leaves a side's length, and so its run's end, off it too.
    expect(riseReplayability(shellFixture('OffLattice', [box([0, 0, 510, 400])]))).toEqual(notRise('corner off the Cell lattice', RUN_END_OFF_LATTICE));
    expect(riseReplayability({...shellFixture('Cell100', [box([0, 0, 500, 400])]), cellSize: 100})).toEqual(notRise('cellSize not 50'));
    expect(riseReplayability(shellFixture('Storey263', [box([0, 0, 500, 400])], 263))).toEqual(notRise('storey height not a whole number of Cells'));
    expect(riseReplayability(shellFixture('Tall', [box([0, 0, 500, 400], 33)]))).toEqual(notRise('a Ring reaching past storey 32'));
    expect(riseReplayability(fixtureByName('FlushRingConflict'))).toEqual({riseReplayable: true});
    const misIndexed = writeInput(shellFixture('Two', [box([0, 0, 500, 400]), box([500, 0, 1000, 400])]));
    misIndexed.rings[0].ringIndex = 1;
    misIndexed.rings[1].ringIndex = 0;
    expect(riseReplayabilityOf(misIndexed)).toEqual(notRise('ringIndex not its array position', ...readBack(misIndexed)));
  });

  // Decision 181, B1, as BSA.D473 requires of the rise flag too.
  it('gives a three-corner Ring the reader\'s refusals alone for the rise flag, and never throws', () => {
    const w = withSide0([[0, 250], [250, 500]]);
    w.rings[0].corners.pop();
    const refusals = readBack(w);
    expect(refusals.length).toBeGreaterThan(0);
    expect(() => riseReplayabilityOf(w)).not.toThrow();
    expect(riseReplayabilityOf(w)).toEqual(notRise(...refusals));
  });

  // BSA.D473: the rise flag, measured on the golden set. Every cppReplayable fixture is riseReplayable, and the 43 it
  // adds are the 44 held back by the rise gate alone, less MidWallRise, whose stretch [330, 610] ends off the lattice.
  // The 44 are BSA.F154's 41 less the three this branch's covered-storey roofs no longer gate (Court5Seed1h300,
  // Court14Seed7h250, StoreyRingConflictSwapped), plus the six `input@1` files U1 deleted (BSA.D467), which build a rise.
  it('flags 55 fixtures cppReplayable and 98 riseReplayable, every cppReplayable one among them (BSA.D473)', () => {
    const cpp = MANIFEST.fixtures.filter(e => e.cppReplayable), rise = MANIFEST.fixtures.filter(e => e.riseReplayable);
    expect([cpp.length, rise.length]).toEqual([55, 98]);
    expect(cpp.every(e => e.riseReplayable)).toBe(true);
    const gateOnly = MANIFEST.fixtures.filter(e => !e.cppReplayable && e.reasons.every(r => r === BUILDS_A_RISE || r === NOT_ONE_WHOLE_RUN));
    expect(gateOnly).toHaveLength(44);
    expect(gateOnly.filter(e => !e.riseReplayable).map(e => e.fixture)).toEqual(['MidWallRise']);
    expect(rise.filter(e => !e.cppReplayable).every(e => gateOnly.includes(e))).toBe(true);
  });

  it('MidWallRise is not riseReplayable: its gable stretch [330, 610] ends off the Cell lattice (BSA.D473)', () => {
    expect(MANIFEST.fixtures.find(x => x.fixture === 'MidWallRise')).toMatchObject({
      cppReplayable: false, reasons: [NOT_ONE_WHOLE_RUN, BUILDS_A_RISE], riseReplayable: false, riseReasons: [RUN_END_OFF_LATTICE],
    });
    expect(COMMITTED).not.toContain('MidWallRise.input.json');
  });

  // The writer's replay fields: each of the three states, as the manifest's schema admits them.
  it('builds the replay fields of each state, an input named exactly where either flag holds (BSA.D473)', () => {
    const box = writeInput(shellFixture('Box', [ring([0, 0, 500, 400], 0, 1, 45)]));
    expect(replayFields('Box', box)).toEqual({cppReplayable: true, riseReplayable: true, input: 'Box.input.json'});
    expect(replayFields('Split', withSide0([[0, 250], [250, 500]]))).toEqual({cppReplayable: false, reasons: [NOT_ONE_WHOLE_RUN], riseReplayable: true, input: 'Split.input.json'});
    expect(replayFields('Gap', withSide0([[0, 200], [250, 500]]))).toEqual({cppReplayable: false, reasons: [NOT_ONE_WHOLE_RUN], riseReplayable: false, riseReasons: [RUNS_NOT_TILING]});
  });

  const replayable = MANIFEST.fixtures.flatMap(e => ('input' in e ? [e] : []));
  it('holds replayable fixtures', () => {
    expect(replayable.length).toBeGreaterThan(0);
  });

  // A replayable residue that throws replays to the same error (decision 161, finding 1).
  it.each(replayable.map(e => [e.fixture, e] as const))('%s: its input replays to its shell and union goldens byte for byte, or to its error', async (name, e) => {
    const read = readInput(JSON.parse(committed(e.input)), name);
    if (!read.ok) throw new Error(read.errors.join('; '));
    if ('error' in e) {
      expect(await buildShellDetailed(read.fixture).then(() => 'built', (x: unknown) => errorMessage(x))).toBe(e.error);
      return;
    }
    const b = await buildShellDetailed(read.fixture);
    expect(goldenText(withFileModelIndices(b.shell, read)) === committed(e.shell)).toBe(true);
    expect(goldenText(unionStages(name, b.union)) === committed(e.union)).toBe(true);
  }, 60_000);
});

/**
 * BSA.D256 M1, as BSA.D473 holds it: the exporter never splits a stretch, standing apart or not. Every authored run of
 * every golden fixture is exactly one wire run in its document: the one run, after spec 16's snap, that meets its
 * stretch, spanning exactly its bounds, with its form, its pitch (its own, else its side's, else its Ring's default) and
 * its gable settings. A fixture read from a document is checked against the runs `readInput` made of it, each found on its
 * file side through the read's model indices and side slots (`snappedSides`).
 */
describe('every authored run is one wire run in its document (BSA.D256 M1, BSA.D473)', () => {
  /** A fixture run's wired settings, each present only where it departs from its default, as `runSettings` reads them. */
  const authoredSettings = (r: SideRun): WiredSettings => ({
    ...(r.maxHeight !== undefined && r.maxHeight > 0 ? {maxHeight: r.maxHeight} : {}),
    ...(r.facing !== undefined && r.facing !== DEFAULT_RISE_FACING ? {facing: r.facing} : {}),
    ...(r.apart ? {apart: true} : {}),
  });

  const authored = GOLDEN_FIXTURES.filter(g => g.fixture.rings.some(r => RING_SIDES.some(c => r.sides?.[c]?.runs?.length)));

  it('checks the goldens that author runs', () => {
    expect(authored.length).toBeGreaterThan(0);
  });

  it.each(authored.map(g => [g.fixture.name, g] as const))('%s: each authored run is exactly one wire run, with its own bounds and settings', (name, g) => {
    const read = readInput(JSON.parse(JSON.stringify(goldenInput(g))), name);
    if (!read.ok) throw new Error(read.errors.join('; '));
    const sides = snappedSides(read);
    g.fixture.rings.forEach((ring, position) => RING_SIDES.forEach((c, ci) => {
      const s = ring.sides?.[c];
      if (!s?.runs?.length) return;
      const {side, lengthCm} = sides[position * RING_SIDES.length + ci];
      const spans = snapRunSpans(side.runs, lengthCm);
      for (const r of s.runs) {
        const meeting = side.runs.flatMap((w, k) => (spans[k].start < r.to && spans[k].end > r.from ? [{w, span: spans[k]}] : []));
        const where = `${name} Ring ${position} side ${c} run [${r.from}, ${r.to}]`;
        expect(meeting, where).toHaveLength(1);
        const [{w, span}] = meeting;
        expect({from: span.start, to: span.end, form: w.form, deg: w.pitchDegrees, settings: runSettings(w)}, where).toEqual(
          {from: r.from, to: r.to, form: WIRE_FORMS[r.form], deg: r.deg ?? s.deg ?? ring.defaultDeg, settings: authoredSettings(r)});
      }
    }));
  });
});
