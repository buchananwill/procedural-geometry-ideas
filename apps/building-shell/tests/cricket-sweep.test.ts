// Covered-storey roofs decision 35 (BSA.D431, BSA.D433, BSA.D437): the cricket sweep. Every layout of the robustness sweeps whose cricket-free shell holds an inverse
// ridge (`CRICKET_SWEEP_CASES`) is built with crickets on, the default, and held to every standard invariant, decision 76's inverse ridge included, and to BSA.D429
// and BSA.D430 as decision 78 reads them (`cricketEnds`). It keeps BSA.D423's stress test: the crickets are built on every trough the generators draw. A layout that
// keeps a trough, because its junction is refused (decision 32), is red here under `ISSUE-building-shell-cricket-residuals.md`, never re-pinned (BSA.D266).
// Each layout is resolved by its own test (`cricketSweepLayout`), so a key that resolves to none fails that test alone and not the file's collection.
import {describe, expect, it} from 'vitest';
import {buildShellDetailed} from '../src/shell.ts';
import {canonicalOfShell, diffCanonical, isEmptyDiff} from '../src/wire/canonical.ts';
import {cricketEnds, cricketFinds} from './cricket-ends.ts';
import {cricketSweepLayout, twinnedKeys} from './cricket-sweep-layouts.ts';
import {CRICKET_SWEEP_CASES} from './robustness-fixtures.ts';
import {invariantViolations} from './shell-invariants.ts';
import {cricketsOf} from '../src/storey.ts';

describe('the cricket sweep: every layout whose cricket-free shell holds a trough, built with crickets on', () => {
  it.each([...CRICKET_SWEEP_CASES])('%s keeps every invariant, creates no vertical face, and ends its ridges on their targets', async key => {
    const l = cricketSweepLayout(key);
    const b = await buildShellDetailed(l.fixture);
    const ends = Object.entries(cricketEnds(b)).flatMap(([reading, lines]) => lines.map(line => `${reading}: ${line}`));
    expect([...invariantViolations(b, l.want), ...l.extra(b), ...ends]).toEqual([]);
    // Each reading found the crickets it reads: a ridge for every cricket part, and two ends for every ridge.
    const finds = cricketFinds(b);
    expect({parts: finds.parts, ridges: finds.ridges, ends: finds.ridgeEnds}).toEqual({parts: cricketsOf(b.union.plans).length, ridges: finds.parts, ends: 2 * finds.parts});
  });
});

describe('the split-band twins (covered-storey roofs decision 69, BSA.D437): a split at one pitch with no half held by the storey above builds its unsplit twin\'s canonical shell, crickets on', () => {
  const twinned = twinnedKeys();

  it('has twins to compare', () => {
    expect(twinned.length).toBeGreaterThan(0);
  });

  it.each(twinned)('%s', async key => {
    const {fixture, twin} = cricketSweepLayout(key);
    if (!twin) throw new Error(`${key} has no twin`);
    const [a, b] = await Promise.all([buildShellDetailed(fixture), buildShellDetailed(twin)]);
    const diff = diffCanonical(canonicalOfShell(a.shell), canonicalOfShell(b.shell));
    expect(isEmptyDiff(diff) ? [] : diff).toEqual([]);
  });
});
