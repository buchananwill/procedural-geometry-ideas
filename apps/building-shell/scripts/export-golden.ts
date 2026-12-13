// Journal decisions 129, 131 and 152: writes the golden set, `golden/`, from `tests/golden-fixtures.ts`, and removes
// any golden JSON the set no longer names. A golden the writer refuses keeps its committed files and manifest entry, and the run exits non-zero naming
// each refusal (BSA.D450). Run from the app as `pnpm --filter @proc-geo/building-shell golden`.
// tests/golden.test.ts fails when a fresh export differs from the committed files, so the commit's hash names the bytes.
import {existsSync, readFileSync} from 'node:fs';
import {mkdir, readdir, rm, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {CORE_SOURCE} from '../vite.config.ts';
import {APP_ROOT, loadModule} from './runner.ts';

/** Where the golden set lives. */
export const GOLDEN_DIR = path.join(APP_ROOT, 'golden');

async function main(): Promise<void> {
  const golden = await loadModule<typeof import('../tests/golden-fixtures.ts')>(APP_ROOT, 'tests/golden-fixtures.ts', CORE_SOURCE);
  const {files, refusals} = await golden.goldenExport(name => (existsSync(path.join(GOLDEN_DIR, name)) ? readFileSync(path.join(GOLDEN_DIR, name), 'utf8') : undefined));
  await mkdir(GOLDEN_DIR, {recursive: true});
  for (const name of await readdir(GOLDEN_DIR)) if (name.endsWith('.json') && !files.has(name)) await rm(path.join(GOLDEN_DIR, name));
  for (const [name, text] of files) await writeFile(path.join(GOLDEN_DIR, name), text, 'utf8');
  console.log(`wrote ${files.size} files to ${path.relative(APP_ROOT, GOLDEN_DIR)}`);
  for (const {fixture, error} of refusals) {
    console.error(`export-golden: refused ${fixture} (${golden.REFUSED_GOLDEN_CLASSES[fixture] ?? 'no class: unattributed'}), its committed files and manifest entry kept: ${error}`);
  }
  if (refusals.length) process.exitCode = 1;
}

main().catch((e: unknown) => {
  console.error(`export-golden: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
