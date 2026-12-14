// Face provenance (journal decision 130, Cell removal decisions 20 to 28 and 64 to 66): every Wall and Gable face lists the
// Ring sides its raw wall came from, the lowest model index winning, read along its own extent. The independent check reads
// the fixture's Ring rectangles here, never the pipeline's spans; `faceSources` is also held on hand-built spans.
import {describe, expect, it} from 'vitest';
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {plateRings} from '../src/cover.ts';
import {EXPORTED_FIXTURES, RING_SIDES, ShellFixture, fixtureByName, ring, storeyRings} from '../src/fixture.ts';
import type {ShellFace} from '../src/faces.ts';
import {sortedUnique} from '../src/numbers.ts';
import {SideSource, SourceSpan, alongWall, compareSources, faceSources, sourceAt} from '../src/provenance.ts';
import type {FaceTag, Vec3} from '../src/tags.ts';
import {ringSideLines} from '../src/ring-forms.ts';
import type {BuildingShell} from '../src/shell.ts';
import {withFileModelIndices} from '../src/wire/dump.ts';
import {readInput, writeInput} from '../src/wire/input-adapter.ts';
import {randomFixtures} from './robustness-fixtures.ts';
import {memoBuilds, shellFixture} from './test-builds.ts';
import {ASYMMETRIC_L, scrambled, sparseModelIndex} from './wire-round-trip-cases.ts';

const build = memoBuilds();
const shellOf = async (f: ShellFixture): Promise<BuildingShell> => (await build(f)).shell;

/**
 * Independently: every Ring side of the face's storey on its plane, facing out its way, lowest model index first, each
 * with its span along the face's `s` axis. The oracle's logic is its own; its shape is `SourceSpan` (decision 155, B9).
 */
function sidesOnPlane(f: ShellFixture, shell: BuildingShell, face: number): SourceSpan[] {
  const {normal, offset, tag} = shell.faces[face];
  const alongY = Math.abs(normal[0]) > Math.abs(normal[1]);
  const outward = alongY ? normal[0] : normal[1];
  // Covered-storey roofs decisions 2 and 4: only a plate Ring's side claims a gable; a Wall face names any Ring standing on the storey.
  const rings = tag.kind === 'Gable' ? plateRings(f, tag.storey) : storeyRings(f, tag.storey);
  return rings.flatMap(({index, ring}) => RING_SIDES.flatMap((side, k) => {
    const l = ringSideLines(ring.rect)[side];
    const onPlane = l.axis === (alongY ? 'x' : 'y') && Math.abs(l.at - offset * outward) <= SHELL_TOLERANCE_CM;
    const facing = (side === 'E' || side === 'N') === outward > 0;
    return onPlane && facing ? [{source: {ringModelIndex: index, side: k}, lo: l.lo, hi: l.hi}] : [];
  }));
}

/** A face's extent along its wall line. */
const extentOf = (face: ShellFace): [lo: number, hi: number] => {
  const along = face.loops.flat().map(p => alongWall(face, p));
  return [Math.min(...along), Math.max(...along)];
};

/**
 * What a Wall face's sources should be, read independently of the pipeline's spans: its extent cut at every side end
 * inside it, each piece taking the lowest-index side on the plane that holds the piece's middle (decision 20). A piece no
 * side holds is reported in `gaps`.
 */
function wallSourcesOf(face: ShellFace, sides: readonly SourceSpan[]): {sources: SideSource[]; gaps: string[]} {
  const tol = SHELL_TOLERANCE_CM;
  const [lo, hi] = extentOf(face);
  const stops = sortedUnique([lo, hi, ...sides.flatMap(s => [s.lo, s.hi]).filter(x => x > lo + tol && x < hi - tol)]);
  const sources: SideSource[] = [], gaps: string[] = [];
  for (let i = 0; i + 1 < stops.length; i++) {
    const mid = (stops[i] + stops[i + 1]) / 2;
    const [best] = sides.filter(x => x.lo - tol <= mid && mid <= x.hi + tol).sort((a, c) => compareSources(a.source, c.source));
    if (!best) gaps.push(`${stops[i]} to ${stops[i + 1]}`);
    else if (!sources.some(x => compareSources(x, best.source) === 0)) sources.push(best.source);
  }
  return {sources: sources.sort(compareSources), gaps};
}

/**
 * Every face's provenance against the independent reading: a face of any kind but Wall and Gable lists none; a Wall or
 * Gable face lists at least one, ascending, each a side that lies on its plane; and a Wall face lists exactly the
 * lowest-index sides that hold its pieces (`wallSourcesOf`), with no piece left unheld.
 */
function provenanceViolations(f: ShellFixture, shell: BuildingShell): string[] {
  const out: string[] = [];
  for (const face of shell.faces) {
    const kind = face.tag.kind;
    if (kind !== 'Wall' && kind !== 'Gable') {
      if (face.sources.length) out.push(`face ${face.id}, a ${kind}, lists sources ${JSON.stringify(face.sources)}`);
      continue;
    }
    if (!face.sources.length) { out.push(`face ${face.id}, a ${kind}, lists no source`); continue; }
    if (JSON.stringify([...face.sources].sort(compareSources)) !== JSON.stringify(face.sources)) out.push(`face ${face.id} lists sources ${JSON.stringify(face.sources)}, not ascending`);
    const sides = sidesOnPlane(f, shell, face.id);
    for (const s of face.sources) {
      if (!sides.some(x => compareSources(x.source, s) === 0)) out.push(`face ${face.id}'s source ${JSON.stringify(s)} lies on no side of its plane`);
    }
    if (kind === 'Gable') continue;
    const {sources, gaps} = wallSourcesOf(face, sides);
    for (const gap of gaps) out.push(`face ${face.id}: no side on its plane holds ${gap}`);
    if (JSON.stringify(face.sources) !== JSON.stringify(sources)) out.push(`face ${face.id} lists sources ${JSON.stringify(face.sources)}, the lowest-index sides holding its pieces are ${JSON.stringify(sources)}`);
  }
  return out;
}

describe('wall provenance (journal decision 130, spec decision 23 as amended)', () => {
  it.each(EXPORTED_FIXTURES.map(f => [f.name, f] as const))('%s: every face lists the Ring sides its raw wall came from, read independently', async (_, f) => {
    expect(provenanceViolations(f, await shellOf(f))).toEqual([]);
  });

  // Random fixtures on a 10 cm grid put Ring corners off the 50 cm lattice, so faces are cut at provenance boundaries.
  it.each(randomFixtures(1, 40, 250).map(f => [f.name, f] as const))('random %s: every face lists the Ring sides it stands on', async (_, f) => {
    expect(provenanceViolations(f, await shellOf(f))).toEqual([]);
  });

  /** Every source a fixture's faces on one wall plane list, by plane. */
  const sourcesOn = (shell: BuildingShell, kind: string, normal: Vec3, offset: number): SideSource[] =>
    shell.faces.filter(x => x.tag.kind === kind && x.normal.every((v, i) => Math.abs(v - normal[i]) < 1e-9) && Math.abs(x.offset - offset) <= SHELL_TOLERANCE_CM)
      .flatMap(x => x.sources);

  it("FlushRingConflict: y = 0 is Ring 0's S side over x 0 to 500 and Ring 1's over 500 to 1000; swapped, the indices follow", async () => {
    expect(sourcesOn(await shellOf(fixtureByName('FlushRingConflict')), 'Wall', [0, -1, 0], 0)).toEqual([{ringModelIndex: 0, side: 0}, {ringModelIndex: 1, side: 0}]);
    expect(sourcesOn(await shellOf(fixtureByName('FlushRingConflictSwapped')), 'Wall', [0, -1, 0], 0)).toEqual([{ringModelIndex: 0, side: 0}, {ringModelIndex: 1, side: 0}]);
  });

  it("OverlapRingConflict: the E sides coincide over y 0 to 400, and the lower index, Ring 0, wins there; swapped, Ring 0 holds the whole wall", async () => {
    expect(sourcesOn(await shellOf(fixtureByName('OverlapRingConflict')), 'Wall', [1, 0, 0], 1000)).toEqual([{ringModelIndex: 0, side: 1}, {ringModelIndex: 1, side: 1}]);
    expect(sourcesOn(await shellOf(fixtureByName('OverlapRingConflictSwapped')), 'Wall', [1, 0, 0], 1000)).toEqual([{ringModelIndex: 0, side: 1}]);
  });

  it("SingleStoreyT: the Gable on x = 1000 stands on Ring 0's E side, side 1", async () => {
    expect(sourcesOn(await shellOf(fixtureByName('SingleStoreyT')), 'Gable', [1, 0, 0], 1000)).toEqual([{ringModelIndex: 0, side: 1}]);
  });
});

describe("a shell from input@2 names the file's own Rings and sides (journal decisions 140's Q3 note and 156, F1)", () => {
  it.each(['FlushRingConflict', 'OverlapRingConflictSwapped', 'Courtyard'])('%s: every source maps back to the Ring and the side slot it came from in the file', async name => {
    const f = fixtureByName(name);
    const file = scrambled(f);
    const read = readInput(JSON.parse(JSON.stringify(file)), name);
    if (!read.ok) throw new Error(read.errors.join('; '));
    const shell = withFileModelIndices(await shellOf(read.fixture), read);
    // The scrambled file gives the fixture's Ring i the model index `sparseModelIndex(i)`, and starts it at corner
    // (i + 1) mod 4, so its compass side k is the file's slot (k - i - 1) mod 4.
    const authored = await shellOf(f);
    const slot = (ring: number, k: number): number => (((k - ring - 1) % 4) + 4) % 4;
    expect(shell.faces.map(x => x.sources)).toEqual(authored.faces.map(x => x.sources.map(s => ({ringModelIndex: sparseModelIndex(s.ringModelIndex), side: slot(s.ringModelIndex, s.side)}))));
  });

  // The gate (decision 156, F1): Ring 0 of the asymmetric L, written starting at its SE corner, holds its W gable at
  // file side 2, not compass side 3.
  it("the rotated L's W gable reports the file's side 2", async () => {
    const w = writeInput(ASYMMETRIC_L);
    const r = w.rings[0];
    r.corners = [...r.corners.slice(1), ...r.corners.slice(0, 1)];
    r.sides = [...r.sides.slice(1), ...r.sides.slice(0, 1)];
    const read = readInput(JSON.parse(JSON.stringify(w)), 'RotatedL');
    if (!read.ok) throw new Error(read.errors.join('; '));
    const shell = withFileModelIndices(await shellOf(read.fixture), read);
    expect(shell.faces.filter(x => x.tag.kind === 'Gable').map(x => x.sources)).toEqual([[{ringModelIndex: 0, side: 2}]]);
  });
});

/**
 * Journal decision 156, F9: the T probe. SingleStoreyT's bar authored as two Rings split along y at 200, both gabling
 * their E sides; the stem buries x = 1000 from y 150 to 350. The visible stretches are Ring 0's from 0 to 150 and Ring
 * 1's from 350 to 500. The Gable's band reaches over the buried stretch, and the face there takes the nearest visible
 * stretch: the gap from 150 to 350 splits at its middle, 250, not at the Rings' split, 200.
 */
describe('provenance from visible stretches only (journal decision 156, F9)', () => {
  const T = shellFixture('TProbeSplit200', [
    ring([0, 0, 1000, 200], 0, 1, 45, {E: {form: 'gable'}}), ring([0, 200, 1000, 500], 0, 1, 45, {E: {form: 'gable'}}), ring([1000, 150, 1400, 350], 0, 1, 45),
  ]);

  it("splits the buried stretch's Gable at the gap's middle: its spans give Ring 0 at y = 240 and Ring 1 at y = 260, and the face names both", async () => {
    const b = await build(T);
    const gable = b.shell.faces.find(x => x.tag.kind === 'Gable' && Math.abs(x.normal[0] - 1) < 1e-9 && Math.abs(x.offset - 1000) <= SHELL_TOLERANCE_CM);
    if (!gable) throw new Error('no Gable on x = 1000');
    expect(sourceAt(b.spans[gable.id], 240, true)).toEqual({ringModelIndex: 0, side: 1});
    expect(sourceAt(b.spans[gable.id], 260, true)).toEqual({ringModelIndex: 1, side: 1});
    expect(gable.sources).toEqual([{ringModelIndex: 0, side: 1}, {ringModelIndex: 1, side: 1}]);
  });

  it('keeps every face on its independent reading', async () => {
    expect(provenanceViolations(T, await shellOf(T))).toEqual([]);
  });
});

// ---- `faceSources` on hand-built spans (Cell removal decisions 20 to 28) -------------------------------------------------

const A: SideSource = {ringModelIndex: 0, side: 0}, B: SideSource = {ringModelIndex: 1, side: 0}, C: SideSource = {ringModelIndex: 2, side: 0};
const span = (lo: number, hi: number, source: SideSource): SourceSpan => ({lo, hi, source});

/** A rectangular face of `kind` on the line y = 0 facing -y (or, with `normal`, any other), its loop over `[lo, hi]` along x. */
function faceOn(kind: FaceTag['kind'], lo: number, hi: number, normal: Vec3 = [0, -1, 0]): ShellFace {
  const tag: FaceTag = {kind, storey: 0, wall: 0, plane: -1, part: 0};
  const loop: Vec3[] = [[lo, 0, 0], [hi, 0, 0], [hi, 0, 250], [lo, 0, 250]];
  return {id: 7, tag, normal, offset: 0, loops: [loop], area: (hi - lo) * 250, sources: []};
}

describe('alongWall: a point on a face\'s wall line', () => {
  it('is world x on a face facing ±y and world y on one facing ±x', () => {
    expect(alongWall(faceOn('Wall', 0, 10, [0, -1, 0]), [3, 5, 7])).toBe(3);
    expect(alongWall(faceOn('Wall', 0, 10, [0, 1, 0]), [3, 5, 7])).toBe(3);
    expect(alongWall(faceOn('Wall', 0, 10, [1, 0, 0]), [3, 5, 7])).toBe(5);
    expect(alongWall(faceOn('Wall', 0, 10, [-1, 0, 0]), [3, 5, 7])).toBe(5);
  });
});

describe('faceSources on hand-built spans (Cell removal decisions 20 to 28, 66)', () => {
  const twoSpans = [span(0, 500, A), span(500, 1000, B)];

  it('lists every source of a face cut at one boundary, ascending by model index then side', () => {
    expect(faceSources(faceOn('Wall', 0, 1000), twoSpans)).toEqual([A, B]);
    expect(faceSources(faceOn('Wall', 0, 1000), [span(0, 500, B), span(500, 1000, A)])).toEqual([A, B]);
  });

  it('lists the one source of a face that no boundary cuts', () => {
    expect(faceSources(faceOn('Wall', 100, 400), twoSpans)).toEqual([A]);
    expect(faceSources(faceOn('Wall', 600, 900), twoSpans)).toEqual([B]);
  });

  it('reads one piece of a face at most SHELL_TOLERANCE_CM across, at its middle', () => {
    expect(faceSources(faceOn('Wall', 499.996, 500), twoSpans)).toEqual([A]);
    expect(faceSources(faceOn('Wall', 500, 500.005), twoSpans)).toEqual([A]);
  });

  it('makes no cut at a boundary within SHELL_TOLERANCE_CM of a face\'s end, so the sliver names no source of its own', () => {
    const spans = [span(0, 0.004, C), span(0.004, 999.996, B), span(999.996, 1000, A)];
    expect(faceSources(faceOn('Wall', 0, 1000), spans)).toEqual([B]);
  });

  it('cuts at a boundary near a lattice line like any other: no lattice plays a part', () => {
    expect(faceSources(faceOn('Wall', 0, 300), [span(0, 100.004, A), span(100.004, 300, B)])).toEqual([A, B]);
  });

  it('ignores a boundary outside the face\'s extent', () => {
    expect(faceSources(faceOn('Wall', 600, 900), [span(0, 300, A), span(300, 700, B), span(700, 1000, C)])).toEqual([B, C]);
  });

  it('refuses a Wall piece in a gap between two spans, naming the face, its kind, its storey and the piece', () => {
    expect(() => faceSources(faceOn('Wall', 0, 300), [span(0, 100, A), span(200, 300, B)])).toThrow(/^(?=.*face 7)(?=.*Wall)(?=.*storey 0)(?=.*piece from 100 to 200)/s);
  });

  it('refuses a Wall face across a gap between two spans of one source, which `sourceBoundaries` does not cut', () => {
    expect(() => faceSources(faceOn('Wall', 0, 300), [span(0, 100, A), span(200, 300, A)])).toThrow(/piece from 0 to 300/);
  });

  it('gives a Gable face over a gap the nearest span on each side of the gap\'s middle', () => {
    expect(faceSources(faceOn('Gable', 0, 300), [span(0, 100, A), span(200, 300, B)])).toEqual([A, B]);
  });

  it('refuses a Gable face on a line with no span at all', () => {
    expect(() => faceSources(faceOn('Gable', 0, 300), [])).toThrow(/Gable.*storey 0/);
  });

  it('refuses a Wall or Gable face off an axis-aligned vertical plane', () => {
    expect(() => faceSources(faceOn('Wall', 0, 300, [0.6, -0.8, 0]), twoSpans)).toThrow(/off an axis-aligned vertical plane/);
    expect(() => faceSources(faceOn('Gable', 0, 300, [0, -0.999, 0.0447]), twoSpans)).toThrow(/off an axis-aligned vertical plane/);
  });

  it.each(['Roof', 'Underside', 'Ground', 'Cheek', 'Internal', 'Tuck'] as const)('lists no source of a %s face', kind => {
    expect(faceSources(faceOn(kind, 0, 1000, kind === 'Roof' ? [0.5, 0, 0.866] : [0, -1, 0]), twoSpans)).toEqual([]);
  });
});
