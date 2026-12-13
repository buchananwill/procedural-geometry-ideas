// WP-V1: the viewer's fixture selector lists every fixture the repo holds a page can build: the roster, the gable rises,
// the gable settings (WP-S2), the Ring conflicts, the port's regressions, the roof-gable research cases, the clean goldens with a committed input,
// the playtest seeds and the defect cases, grouped, with a text filter.
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {HOLED_CAUSES} from '../src/roof/skeleton.ts';
import {describe, expect, it} from 'vitest';
import {GABLE_SETTING_FIXTURES, HOLED_FIXTURES, HOLED_REFUSALS, PORT_FIXTURES, RING_CONFLICT_FIXTURES, RING_SIDES, RISE_FIXTURES, SHELL_FIXTURES} from '../src/fixture.ts';
import {
  CatalogueGroup, CatalogueSources, InputFile, PLAYTEST_SEED_STEMS, catalogueGroups, choosableCount, filterCatalogue, filterTerms,
  goldenInputFiles, leftOutValue, playtestFiles,
} from '../src/viewer/catalogue.ts';
import {RESIDUE_CLASS_NAMES, RETIRED_RESIDUE_CLASSES} from '../src/golden.ts';
import {parseDefectCases} from '../src/viewer/defect-cases.ts';
import {inMemorySources} from '../src/viewer/defect-sources.ts';
import {draftFixtureOfJson, editDraftOf} from '../src/viewer/draft.ts';
import {settledSettings} from '../src/viewer/edit.ts';
import {selectionFromHash, selectionName} from '../src/viewer/hash.ts';
import {CONFLICT_TABLE_NAMES, PINNED_CASES, PIN_TABLES, RESIDUE_TABLE_NAMES} from '../src/viewer/pinned-cases.ts';
import {RESEARCH_ENTRIES} from '../src/viewer/research-cases.ts';
// The page's own roster and refused layouts (holed roof decision 58), each refused layout with its cause.
import {LISTED_FIXTURES as LISTED, REFUSED_LAYOUTS as REFUSED} from '../src/viewer/rosters.ts';
import {readInput} from '../src/wire/input-adapter.ts';
import {GOLDEN_FIXTURES} from './golden-fixtures.ts';
import {pinClass} from './pin-table.ts';

const APP = new URL('../', import.meta.url);
const manifest: unknown = JSON.parse(readFileSync(new URL('golden/manifest.json', APP), 'utf8'));
const goldens = goldenInputFiles(manifest, new Set(LISTED.map(f => f.name)));
const cases = parseDefectCases(manifest, inMemorySources(GOLDEN_FIXTURES, PINNED_CASES, LISTED));

/**
 * The pinned groups the pin tables define, in the selector's order: each residue class some key's first residue pin has
 * (in `RESIDUE_CLASS_NAMES` order), then each conflict table that pins a key no residue table pins.
 */
function pinnedGroupLabelsOfTables(): string[] {
  const firstResidue = new Map<string, string>();
  for (const t of RESIDUE_TABLE_NAMES) for (const [key, pin] of PIN_TABLES.residue[t]) if (!firstResidue.has(key)) firstResidue.set(key, pinClass(pin));
  const classes = new Set(firstResidue.values());
  const conflictOnly = CONFLICT_TABLE_NAMES.filter(t => PIN_TABLES.conflict[t].some(([key]) => !firstResidue.has(key)));
  return [...RESIDUE_CLASS_NAMES.filter(c => classes.has(c)).map(c => `Pinned: ${c}`), ...conflictOnly.map(t => `Pinned conflicts: ${t}`)];
}
const sources: CatalogueSources = {
  shell: SHELL_FIXTURES, rises: RISE_FIXTURES, gableSettings: GABLE_SETTING_FIXTURES, conflicts: RING_CONFLICT_FIXTURES, port: PORT_FIXTURES, holed: HOLED_FIXTURES, refusals: REFUSED,
  research: RESEARCH_ENTRIES, defects: cases, goldens, playtest: playtestFiles(), pinned: PINNED_CASES,
  // The labels' facts are `viewer-facts.test.ts`'s: here every label is its bare name.
  facts: {},
};
const groups = catalogueGroups(sources);
const values = (gs: readonly CatalogueGroup[]): string[] => gs.flatMap(g => g.entries.map(e => e.value));
const read = (f: InputFile): unknown => JSON.parse(readFileSync(new URL(f.path, APP), 'utf8'));

describe('the input files the selector reads', () => {
  it('lists every playtest seed in fixtures/playtest, and only those', () => {
    const onDisk = readdirSync(new URL('fixtures/playtest/', APP)).filter(n => n.endsWith('.input.json')).map(n => n.slice(0, -'.input.json'.length));
    expect([...PLAYTEST_SEED_STEMS].sort()).toEqual(onDisk.sort());
  });

  it('lists the clean goldens with a committed input that no in-memory fixture names', () => {
    expect(goldens.map(g => g.name)).toEqual([
      'FlushOverReflex300', 'FlushOverReflex250', 'UpperUJoinedByEdgeContact', 'FullWingsProbe',
      // Holed roof decision 48: a defect case until the holed roof cured its cut-piece overshoot.
      'OffCentreCourtyard',
      // BSA.D473: a rise golden, its input shipped because it is riseReplayable.
      'Court5Seed1h300', 'Court16Seed1h250',
      'SplitBandMixedPitch', 'SplitBand45',
      // BSA.D473: a rise golden, its input shipped because it is riseReplayable.
      'SplitBandAllGable75',
      'GablePitchL', 'AsymmetricLScrambled', 'SB400-600B100S500g60r024',
      // BSA.D473: FlushRingConflict's, OverlapRingConflict's, ThreeRingConflict's and DistantRingConflict's oracles build
      // a rise, so each ships its input as riseReplayable.
      'FlushRingConflictFileReversed', 'OverlapRingConflictFileReversed', 'PitchRingConflictFileReversed', 'ThreeRingConflictFileReversed',
      'StoreyRingConflictFileReversed', 'BandPitchConflictFileReversed', 'DistantRingConflictFileReversed', 'HoleRingConflictFileReversed',
      // Holed roof decision 48: a defect case until the holed roof cured its Cheek; BSA.D473: a rise golden, riseReplayable.
      'Court14Seed7h250',
      // Holed roof decision 48: a defect case until the holed roof cured its cut-piece overshoot.
      'CourtyardAt22.5-45s',
      // Journal decisions 260 to 262 (WP-C2): a defect case until the solve dropped its fully internal Ring.
      'CourtyardJutSwapped',
      // Journal decision 272 (WP-C3): the tuck oracle; BSA.D473: it builds a covered rise, and is riseReplayable.
      'U8Seed6h300',
    ]);
  });

  it('leaves no golden with a committed input unoffered: each is a listed fixture, a golden file or a defect case', () => {
    const entries = (manifest as {fixtures: {fixture: string; input?: string}[]}).fixtures.filter(e => e.input !== undefined);
    const offered = new Set([...LISTED.map(f => f.name), ...goldens.map(g => g.name), ...cases.map(c => c.name)]);
    expect(entries.filter(e => !offered.has(e.fixture)).map(e => e.fixture)).toEqual([]);
  });

  it.each([...goldens, ...playtestFiles()].map(f => [f.name, f] as const))('%s exists, reads, and reads as a draft', (_, f) => {
    expect(existsSync(new URL(f.path, APP))).toBe(true);
    const json = read(f);
    expect(readInput(json, f.name).ok).toBe(true);
    expect(draftFixtureOfJson(json, f.name).ok).toBe(true);
  });

  it('reads nothing from a manifest with no fixtures list', () => {
    expect(goldenInputFiles({}, new Set())).toEqual([]);
    expect(goldenInputFiles(null, new Set())).toEqual([]);
  });
});

describe('catalogueGroups', () => {
  it('groups the selector in a fixed order, a pinned group for each class and conflict table the pin tables fill', () => {
    const pinnedGroups = pinnedGroupLabelsOfTables();
    expect(groups.map(g => g.label)).toEqual([
      'Fixtures', 'Gable rises', 'Gable settings', 'Ring conflicts', 'Port regressions', 'Holed fixtures', 'Holed refusals', 'Roof-gable research cases', 'Goldens (golden/*.input.json)',
      'Playtest seeds (fixtures/playtest)', 'Defect cases', ...pinnedGroups,
    ]);
    // The user's reference class keeps its group; a class the golden set records as emptied has none.
    expect(pinnedGroups).toContain('Pinned: algorithm-B Cheek');
    expect(RETIRED_RESIDUE_CLASSES.length).toBeGreaterThan(0);
    for (const c of RETIRED_RESIDUE_CLASSES) expect(groups.map(g => g.label)).not.toContain(`Pinned: ${c}`);
    expect(catalogueGroups({...sources, draft: {value: 'draft', label: 'x-draft'}}).at(-1)).toEqual({label: 'Draft', entries: [{value: 'draft', label: 'x-draft'}]});
  });

  it('lists every gable setting fixture in its own group, and "Edit" on one gives a draft that keeps every setting (per-stretch gable settings decision 22)', () => {
    const of = (label: string) => groups.find(g => g.label === label)?.entries ?? [];
    expect(of('Gable settings').map(e => e.value)).toEqual(GABLE_SETTING_FIXTURES.map(f => f.name));
    let held = 0;
    for (const f of GABLE_SETTING_FIXTURES) {
      const d = editDraftOf(f);
      expect(d.validation, f.name).toEqual({ok: true});
      // Every run of the fixture that carries a setting has a stretch of its draft over the same span with the same settings.
      f.rings.forEach((r, i) => RING_SIDES.forEach(side => {
        for (const run of r.sides?.[side]?.runs ?? []) {
          const settings = settledSettings(run);
          if (!Object.keys(settings).length) continue;
          held++;
          const match = d.fixture.rings[i].sides?.[side]?.runs?.find(x => x.from === run.from && x.to === run.to && x.form === run.form);
          expect(match && settledSettings(match), `${f.name} Ring ${i} ${side} [${run.from}, ${run.to}]`).toEqual(settings);
        }
      }));
    }
    expect(held).toBeGreaterThan(10);
  });

  it('lists every Ring conflict, port and research case, each research case by its id and title', () => {
    const of = (label: string) => groups.find(g => g.label === label)?.entries ?? [];
    expect(of('Ring conflicts').map(e => e.value)).toEqual(RING_CONFLICT_FIXTURES.map(f => f.name));
    expect(of('Port regressions').map(e => e.value)).toEqual(PORT_FIXTURES.map(f => f.name));
    const research = of('Roof-gable research cases');
    expect(research).toHaveLength(53);
    expect(research.find(e => e.value === 'research-2b')?.label).toBe('2b: T, only the south segment gabled, north hipped');
    // Holed roof decision 55: the courtyard's label carries no cut.
    expect(research.find(e => e.value === 'research-9a')?.label).toBe('9a: Courtyard, outer 1000, inner (200,200)-(800,800)');
    const left = research.filter(e => e.disabled);
    expect(left.map(e => e.value)).toEqual(['4g', '5a', '5b', '5c', '5d', '5e', '9b'].map(leftOutValue));
    for (const e of left) expect(e.label).toMatch(/\(left out: .+\)$/);
  });

  it('gives every option a value of its own, so a value and a #hash name one thing', () => {
    const vs = values(groups);
    expect(new Set(vs).size).toBe(vs.length);
  });

  it('lists every choosable entry the hash can name, each to its own kind', () => {
    for (const v of values(groups).filter(x => !x.startsWith('research-left-out-'))) {
      const sel = selectionFromHash(`#${encodeURIComponent(v)}`, {fixtures: LISTED, cases, files: [...goldens, ...playtestFiles()], pinned: PINNED_CASES});
      expect(sel.kind).not.toBe('draft');
      expect(selectionName(sel)).toBe(v);
    }
  });

  it('counts what can be chosen', () => {
    // 8 are listed disabled: the 7 left-out research cases, and the defect case GapAligned1, which the facts regeneration left with no pin or facts entry (BSA.D448).
    expect(choosableCount(groups)).toBe(values(groups).length - 8);
  });
});

describe('selectionFromHash with input files', () => {
  const files = [...goldens, ...playtestFiles()];

  it('names a research case as a fixture, a golden or seed as a file', () => {
    const r = selectionFromHash('#research-2b', {fixtures: LISTED, cases, files});
    expect(r.kind === 'fixture' && r.fixture.name).toBe('research-2b');
    const g = selectionFromHash('#FullWingsProbe', {fixtures: LISTED, cases, files});
    expect(g).toEqual({kind: 'file', file: {name: 'FullWingsProbe', path: 'golden/FullWingsProbe.input.json'}});
    const s = selectionFromHash('#prototype-seed.0.MultiRunSide.0', {fixtures: LISTED, cases, files});
    expect(s.kind).toBe('file');
  });

  it('looks in the roster before the files, so a file never shadows a listed fixture', () => {
    const clash: InputFile = {name: SHELL_FIXTURES[1].name, path: 'golden/x.input.json'};
    expect(selectionFromHash(`#${SHELL_FIXTURES[1].name}`, {fixtures: LISTED, cases: [], files: [clash]}).kind).toBe('fixture');
  });

  it('names the first fixture for an unknown hash, as before', () => {
    const sel = selectionFromHash('#no-such', {fixtures: LISTED, cases, files});
    expect(sel.kind === 'fixture' && sel.fixture.name).toBe(SHELL_FIXTURES[0].name);
  });
});

describe('filterCatalogue', () => {
  it('keeps everything for an empty query', () => {
    expect(filterCatalogue(groups, '  ')).toEqual(groups);
  });

  it('matches every word against the group, label and value, ignoring case', () => {
    expect(filterTerms(' T  South ')).toEqual(['t', 'south']);
    const hit = filterCatalogue(groups, '2b SOUTH');
    expect(values(hit)).toEqual(['research-2b']);
    expect(filterCatalogue(groups, 'port').find(g => g.label === 'Port regressions')?.entries).toHaveLength(PORT_FIXTURES.length);
    expect(values(filterCatalogue(groups, 'short ranges'))).toEqual(['research-9c', 'research-9d']);
  });

  it('drops groups with no match, and keeps the entry on show whatever the query', () => {
    expect(filterCatalogue(groups, 'zzz-no-match')).toEqual([]);
    const kept = filterCatalogue(groups, 'zzz-no-match', 'DefaultChalet');
    expect(kept).toEqual([{label: 'Fixtures', entries: [{value: 'DefaultChalet', label: 'DefaultChalet'}]}]);
  });
});

describe('the holed roof in the selector (holed roof decisions 39 and 58)', () => {
  const of = (label: string) => groups.find(g => g.label === label)?.entries ?? [];

  it('lists every holed fixture by name', () => {
    expect(of('Holed fixtures').map(e => e.value)).toEqual(HOLED_FIXTURES.map(f => f.name));
  });

  it('lists every refused layout, loadable, marked refused with its cause in the user\'s terms', () => {
    const entries = of('Holed refusals');
    expect(entries.map(e => e.value)).toEqual(HOLED_REFUSALS.map(r => r.fixture.name));
    for (const [k, e] of entries.entries()) {
      expect(e.disabled).toBeUndefined();
      expect(e.label).toBe(`${HOLED_REFUSALS[k].fixture.name} (refused: ${HOLED_CAUSES[HOLED_REFUSALS[k].kind]})`);
    }
    // A refused layout's value is the fixture the page loads, so its hard error is what the failure panel shows.
    for (const r of HOLED_REFUSALS) expect(selectionFromHash(`#${r.fixture.name}`, {fixtures: LISTED, cases}).kind).toBe('fixture');
  });
});
