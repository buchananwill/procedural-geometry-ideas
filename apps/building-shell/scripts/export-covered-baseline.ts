// Writes `tests/covered-baseline.json`: the facts of every golden fixture that builds, read from the `golden/` directory of the tree it runs in, and the
// top storey's `planStorey` rises as that tree plans them (`tests/covered-facts.ts`). The committed baseline is the tree at `afe94a6`, the covered-storey
// roofs branch's base, so it was produced from a `git archive` of that commit, never a checkout:
//   git archive afe94a6 apps/building-shell packages/core packages/test-fixtures tsconfig.base.json package.json pnpm-workspace.yaml | tar -x -C <copy>
//   (node_modules junctions from the copy's root, apps/building-shell and packages/core to this repo's), then, in the copy's apps/building-shell, with
//   this script, tests/covered-facts.ts and tests/top-surface.ts copied in:
//   node --experimental-strip-types --disable-warning=ExperimentalWarning scripts/export-covered-baseline.ts <out.json> <fixtures whose top surface is sampled, comma-separated>
// The sampled fixtures are those of prediction 68 (`tests/covered-roofs.ts`, `CLASS_68`); `tests/covered-predictions.test.ts` holds the list
// against the baseline, so neither can go stale.
// The pipeline loads through Vite's module runner with the core-source alias restated, as `export-golden.ts` does.
import {readFileSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import type {InlineConfig} from 'vite';
import {z} from 'zod';
import {CORE_SOURCE} from '../vite.config.ts';

const APP_ROOT = fileURLToPath(new URL('..', import.meta.url));
const GOLDEN_DIR = path.join(APP_ROOT, 'golden');

/** The manifest's entries, read for the files each names and the genus its union measured; a fixture whose build threw names none. */
const ManifestSchema = z.object({
  fixtures: z.array(z.object({fixture: z.string(), shell: z.string().optional(), union: z.string().optional(), measuredGenus: z.array(z.number()).optional()})),
});

/** A golden union file's output mesh, as lists. */
const UnionFileSchema = z.object({unionOutput: z.object({positions: z.array(z.number()), tris: z.array(z.number()), faceIDs: z.array(z.number())})});

const readJson = (file: string): unknown => JSON.parse(readFileSync(path.join(GOLDEN_DIR, file), 'utf8'));

async function main(): Promise<void> {
  const [out, gridList = ''] = process.argv.slice(2);
  if (!out) throw new Error('usage: export-covered-baseline.ts <out.json> [fixtures to sample, comma-separated]');
  const sampled = new Set(gridList.split(',').filter(Boolean));
  const {runnerImport} = await import('vite');
  const config: InlineConfig = {root: APP_ROOT, logLevel: 'error', resolve: {alias: [{find: /^@proc-geo\/core$/, replacement: CORE_SOURCE}]}};
  const load = async <M>(file: string): Promise<M> => (await runnerImport<M>(path.join(APP_ROOT, file), config)).module;
  const facts = await load<typeof import('../tests/covered-facts.ts')>('tests/covered-facts.ts');
  const golden = await load<typeof import('../tests/golden-fixtures.ts')>('tests/golden-fixtures.ts');
  const storey = await load<typeof import('../src/storey.ts')>('src/storey.ts');
  const fixture = await load<typeof import('../src/fixture.ts')>('src/fixture.ts');
  const manifest = ManifestSchema.parse(readJson('manifest.json'));
  const fixtures: Record<string, ReturnType<typeof facts.factsOfShell>> = {};
  for (const entry of manifest.fixtures) {
    if (!entry.shell || !entry.union) continue;
    const g = golden.GOLDEN_FIXTURES.find(x => x.fixture.name === entry.fixture);
    if (!g) throw new Error(`${entry.fixture}: no golden fixture of that name`);
    const top = Math.max(...fixture.storeysOf(g.fixture));
    const topRises = z.array(z.unknown()).parse(JSON.parse(JSON.stringify(storey.planStorey(g.fixture, top).rises ?? [])));
    let topGrid: ReturnType<typeof facts.sampleTopGrid> | undefined;
    if (sampled.has(entry.fixture)) {
      const {unionOutput} = UnionFileSchema.parse(readJson(entry.union));
      const mesh = {positions: Float32Array.from(unionOutput.positions), tris: Uint32Array.from(unionOutput.tris), faceIDs: Uint32Array.from(unionOutput.faceIDs)};
      topGrid = facts.sampleTopGrid(mesh, facts.gridOver(mesh));
    }
    fixtures[entry.fixture] = facts.factsOfShell(facts.ShellFileSchema.parse(readJson(entry.shell)), entry.measuredGenus ?? [], topRises, topGrid);
  }
  await writeFile(out, `${JSON.stringify({commit: facts.BASE_COMMIT, fixtures})}\n`, 'utf8');
  console.log(`wrote ${Object.keys(fixtures).length} fixtures to ${out}`);
}

main().catch((e: unknown) => {
  console.error(`export-covered-baseline: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
