// The rosters and readers the covered-storey roofs predictions (48 to 59, 67, 68) and locality decisions (60 to 66) share: which fixtures they run over,
// which of them the spec names as changed, the baseline measured at the branch's base, and the reads of a build that more than one of them asks.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {PartKind} from '../src/storey.ts';
import {planOutline, plateRings} from '../src/cover.ts';
import type {ShellFace} from '../src/faces.ts';
import {COVERED_STOREY_FIXTURES, ShellFixture, named, storeyRings, storeysOf} from '../src/fixture.ts';
import {Pt, Rect, add, mul} from '../src/roof/model.ts';
import {WALL_LINE_EPS} from '../src/roof/wall-line.ts';
import type {ShellBuild} from '../src/shell.ts';
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {BaselineSchema, FixtureFacts} from './covered-facts.ts';
import {GOLDEN_FIXTURES} from './golden-fixtures.ts';

/** The branch's base: the golden set's every fixture that built there, measured at `afe94a6` (`scripts/export-covered-baseline.ts`). */
export const BASELINE = BaselineSchema.parse(JSON.parse(readFileSync(fileURLToPath(new URL('./covered-baseline.json', import.meta.url)), 'utf8')));

/** The golden set's fixtures, in the golden set's order. */
export const GOLDEN: readonly ShellFixture[] = GOLDEN_FIXTURES.map(g => g.fixture);

/** The golden set and the covered-storey roster: the fixtures the held predictions (54, 55, 57, 58, 59) and the locality invariants run over. */
export const ROSTER: readonly ShellFixture[] = [...GOLDEN, ...COVERED_STOREY_FIXTURES];

/** The golden fixtures that built at the base, so a baseline holds them; the one that threw there has no base to compare to (`G5.86h250`, cured by the Cell removal). */
export const IN_BASE: readonly ShellFixture[] = GOLDEN.filter(f => f.name in BASELINE.fixtures);

/** The golden fixtures with no baseline: every one threw at the base. */
export const NOT_IN_BASE: readonly string[] = GOLDEN.filter(f => !(f.name in BASELINE.fixtures)).map(f => f.name);

/** A fixture's baseline facts; a fixture the base never built is an error. */
export function baseOf(f: ShellFixture): FixtureFacts {
  const facts = BASELINE.fixtures[f.name];
  if (!facts) throw new Error(`${f.name}: the base built no shell of it`);
  return facts;
}

/** A covered-storey roster fixture by name. */
export const covered = (name: string): ShellFixture => named(COVERED_STOREY_FIXTURES, name, 'COVERED_STOREY_FIXTURES');

/** The fixture's top storey: the one no storey stands over. */
export const topOf = (f: ShellFixture): number => Math.max(...storeysOf(f));

/** Whether a fixture stands on one storey only. */
export const isSingleStorey = (f: ShellFixture): boolean => storeysOf(f).length === 1;

/**
 * Prediction 58's family: the fixtures whose lower storey's S gable would rise through the storey above at 60 degrees. The base swallowed their upper storey; the head
 * clips the gable and the upper storey emerges.
 */
export const EMERGING_FAMILY: readonly string[] = [
  'NarrowUpperStorey', 'NarrowUpperStoreyGabled', 'PortNarrowUpper300', 'PortNarrowUpperGabled300', 'PortPokeOut250', 'PortPokeOut300',
];

/** The storeys of `f` whose plate Rings are fewer than the Rings standing on them: prediction 68's class. */
export const platesFewerThanStanding = (f: ShellFixture): number[] => storeysOf(f).filter(n => plateRings(f, n).length < storeyRings(f, n).length);

/** The golden fixtures prediction 68 reads: those with a storey whose plate Rings are fewer than the Rings standing on it. */
export const CLASS_68: readonly ShellFixture[] = GOLDEN.filter(f => platesFewerThanStanding(f).length > 0);

/** The rectangles of the plate Rings of storey `n` of `f`. */
export const plateRects = (f: ShellFixture, n: number): Rect[] => plateRings(f, n).map(r => r.ring.rect);

/** Whether `p` lies in `rect`, its edge included within the shell tolerance. */
export const inRect = ({x, y}: Pt, [x0, y0, x1, y1]: Rect): boolean =>
  x >= x0 - SHELL_TOLERANCE_CM && x <= x1 + SHELL_TOLERANCE_CM && y >= y0 - SHELL_TOLERANCE_CM && y <= y1 + SHELL_TOLERANCE_CM;

/** The faces of storey `n` that come from its roof parts (hip solids, gable pieces, rises and crickets) rather than its wall prisms, by the part each carries. */
export function roofPartFaces(b: ShellBuild, n: number, kinds: readonly PartKind[] = ['hip', 'gable']): ShellFace[] {
  const kindOf = new Map(b.union.parts.map(p => [p.id, p.kind]));
  return b.shell.faces.filter(f => {
    const kind = kindOf.get(f.tag.part);
    return f.tag.storey === n && kind !== undefined && kinds.includes(kind);
  });
}

/** The points of a face's bottom edges, those at its lowest level, each edge cut into `parts` stretches and read at their middles. */
function bottomPoints(face: ShellFace, parts: number): Pt[] {
  const level = Math.min(...face.loops.flat().map(v => v[2]));
  return face.loops.flatMap(loop => loop.flatMap((a, i) => {
    const c = loop[(i + 1) % loop.length];
    if (Math.abs(a[2] - level) > SHELL_TOLERANCE_CM || Math.abs(c[2] - level) > SHELL_TOLERANCE_CM) return [];
    return Array.from({length: parts}, (_, k): Pt => ({x: a[0] + ((c[0] - a[0]) * (k + 0.5)) / parts, y: a[1] + ((c[1] - a[1]) * (k + 0.5)) / parts}));
  }));
}

/**
 * Prediction 54: every output Gable face of storey n that stands on a stretch of wall top storey n + 1 covers (decision 13: storey n + 1's plan holds the point
 * just inside the wall), each a line naming the face and a point of the stretch. A face is read along its bottom edges, each cut into 8 stretches.
 */
export function gablesOnCoveredWallTop(f: ShellFixture, faces: readonly ShellFace[]): string[] {
  const plans = new Map<number, ReturnType<typeof planOutline>>();
  const above = (n: number): ReturnType<typeof planOutline> => {
    const known = plans.get(n);
    if (known) return known;
    const plan = planOutline(f, n + 1);
    plans.set(n, plan);
    return plan;
  };
  return faces.flatMap(face => {
    if (face.tag.kind !== 'Gable') return [];
    const inward = {x: -face.normal[0], y: -face.normal[1]};
    const hit = bottomPoints(face, 8).find(p => above(face.tag.storey).inside(add(p, mul(inward, WALL_LINE_EPS))));
    return hit ? [`Gable face ${face.id} of storey ${face.tag.storey} stands on a wall top storey ${face.tag.storey + 1} covers, at (${hit.x.toFixed(2)}, ${hit.y.toFixed(2)})`] : [];
  });
}
