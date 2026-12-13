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
  RETIRED_RESIDUE_CLASSES, Replayability, UnionStages, buildsARise,
  cppReplayability, cppReplayabilityOf, goldenText, unionStages,
} from '../src/golden.ts';
import {BuildingShell, buildShellDetailed} from '../src/shell.ts';
import {withFileModelIndices} from '../src/wire/dump.ts';
import {readInput, writeInput} from '../src/wire/input-adapter.ts';
import type {BuildingShellInputV1, WireRun, WireVec2} from '../src/wire/input-types.ts';
import {planStorey, roofForms} from '../src/storey.ts';
import {
  GOLDEN_FIXTURES, MODEL_ORDER_CONFLICTS, MODEL_ORDER_ORACLES, RESIDUE_CLASSES, RING_DROP_ORACLES, RULE_ORACLES, UNMOVED_BY_FILE_ORDER, fileReversedName,
  REFUSED_GOLDEN_CLASSES, filesOfFixture, goldenExport, goldenInput,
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
    const doc = JSON.parse(committed('AsymmetricLScrambled.input.json')) as BuildingShellInputV1;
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
    const doc = JSON.parse(committed(`${name}.input.json`)) as BuildingShellInputV1;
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
  // The document is the oracle's own, read from its golden fixture: one whose fixture builds a rise ships no input file
  // (gable rise decision 17), but its document is still the one its shell was read from.
  it.each(MODEL_ORDER_CONFLICTS.map(fileReversedName))('%s: its document lists the Rings in reverse model order, each ringIndex its position, and is flagged', name => {
    const g = MODEL_ORDER_ORACLES.find(x => x.fixture.name === name);
    if (!g?.file) throw new Error(`${name} is not read from a document`);
    const doc = g.file.document;
    if (cppReplayabilityOf(doc).cppReplayable) expect(JSON.parse(committed(`${name}.input.json`))).toEqual(doc);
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
  function reasons(w: BuildingShellInputV1): string[] {
    const on = (v: number): boolean => Math.abs(v - 50 * Math.round(v / 50)) <= 1e-6;
    const refusals = readBack(w);
    return [
      ...(w.rings.every(r => r.corners.every(c => on(c.x) && on(c.y))) ? [] : ['corner off the Cell lattice']),
      ...(w.rings.every((r, i) => r.ringIndex === i) ? [] : ['ringIndex not its array position']),
      ...(w.cellSizeCm === 50 ? [] : ['cellSize not 50']),
      ...(on(w.storeyHeightCm) ? [] : ['storey height not a whole number of Cells']),
      ...(w.rings.every(r => r.baseStorey + r.storeys <= 32) ? [] : ['a Ring reaching past storey 32']),
      ...(refusals.length ? refusals : [...runShape(w), ...rises(w)]),
    ];
  }

  /**
   * Gable rise decision 17 (WP-G2): a document whose fixture builds a rise on any storey is not yet replayable, the rule
   * restated from the pipeline's own derivation of each storey's union walls, journal decision 220's rises included, and
   * its covered rises (journal decision 243, rule 3).
   */
  function rises(w: BuildingShellInputV1): string[] {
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
  function runShape(w: BuildingShellInputV1): string[] {
    const snap = (v: number): number => Math.round(v * 1024) / 1024;
    const oneWholeRun = (corners: readonly WireVec2[], j: number, runs: readonly WireRun[]): boolean => {
      const a = corners[j], b = corners[(j + 1) % corners.length];
      const length = Math.abs(snap(b.x) - snap(a.x)) + Math.abs(snap(b.y) - snap(a.y));
      return runs.length === 1 && Math.abs(runs[0].startCm) <= 1e-6 && Math.abs(runs[0].endCm - length) <= 1e-6;
    };
    return w.rings.every(r => r.sides.every((s, j) => oneWholeRun(r.corners, j, s.runs))) ? [] : ['a side not one run from 0 to its length'];
  }

  /** Decision 158, 2's condition: the prototype's own reader accepts the written file, or each refusal is a reason. */
  function readBack(w: BuildingShellInputV1): string[] {
    const r = readInput(JSON.parse(JSON.stringify(w)), 'readBack');
    return r.ok ? [] : r.errors.map(x => `readInput refuses it: ${x}`);
  }

  // Decision 161, finding 1: a replayable fixture's input is written whether it builds or throws.
  it.each(GOLDEN_FIXTURES.map(g => [g.fixture.name, g] as const))('%s: its flag and reasons agree with the rule, and its input is written exactly when replayable', (name, g) => {
    const e = MANIFEST.fixtures.find(x => x.fixture === name);
    const why = reasons(goldenInput(g));
    expect(e && {cppReplayable: e.cppReplayable, reasons: 'reasons' in e ? e.reasons : undefined, input: 'input' in e ? e.input : undefined}).toEqual(
      why.length ? {cppReplayable: false, reasons: why, input: undefined} : {cppReplayable: true, reasons: undefined, input: `${name}.input.json`});
    if (!why.length) expect(committed(`${name}.input.json`)).toBe(goldenText(goldenInput(g)));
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
  const withSide0 = (runs: readonly RunTuple[]): BuildingShellInputV1 => {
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
    const offGrid = (runs: readonly RunTuple[]): BuildingShellInputV1 => {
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
