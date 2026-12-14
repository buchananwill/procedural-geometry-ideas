// Writes `tests/covered-baseline.json`: what the golden set's fixtures were at the covered-storey roofs branch's base (`BASE_COMMIT`), which the predictions compare the head with.
// The base is extracted from git into a temporary tree, never checked out, and each golden fixture is built by that tree's own pipeline. A fixture that throws there is left out,
// and named. Run from the app as `pnpm --filter @proc-geo/building-shell covered-baseline`.
import {execFileSync} from 'node:child_process';
import {mkdtempSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {errorMessage} from '../src/errors.ts';
import type {FixtureFacts} from '../tests/covered-facts.ts';
import {CORE_SOURCE} from '../vite.config.ts';
import {APP_ROOT, loadModule} from './runner.ts';

const REPO_ROOT = path.resolve(APP_ROOT, '../..');

/** What of the repository the base's pipeline needs: the app, core, and the config they extend. */
const BASE_PATHS = ['apps/building-shell', 'packages/core', 'tsconfig.base.json', 'package.json', 'pnpm-workspace.yaml'];

/** Where each tree of the base finds its dependencies: this repository's own install. */
const LINKED_MODULES = ['', 'apps/building-shell', 'packages/core'];

/** The base commit's tree, extracted into `tree` and linked to this repository's `node_modules`. */
function extractBase(commit: string, tree: string): void {
  execFileSync('git', ['archive', '--format=tar', `--output=${path.join(tree, 'base.tar')}`, commit, ...BASE_PATHS], {cwd: REPO_ROOT});
  execFileSync('tar', ['-xf', 'base.tar'], {cwd: tree});
  for (const dir of LINKED_MODULES) symlinkSync(path.join(REPO_ROOT, dir, 'node_modules'), path.join(tree, dir, 'node_modules'), 'junction');
}

/** `value` as JSON, indented, with every array and object of scalars on one line: a re-export reads as a diff of facts. */
function prettyJson(value: unknown): string {
  const oneLine = (text: string): string => text.replace(/\s*\n\s*/g, ' ');
  const text = JSON.stringify(value, null, 2).replace(/\[[^[\]{}]*\]/g, oneLine).replace(/\{[^{}]*\}/g, oneLine);
  if (!isDeepStrictEqual(JSON.parse(text), JSON.parse(JSON.stringify(value)))) throw new Error('the compacted JSON is not the value');
  return `${text}\n`;
}

async function main(): Promise<void> {
  const facts = await loadModule<typeof import('../tests/covered-facts.ts')>(APP_ROOT, 'tests/covered-facts.ts', CORE_SOURCE);
  const roofs = await loadModule<typeof import('../tests/covered-roofs.ts')>(APP_ROOT, 'tests/covered-roofs.ts', CORE_SOURCE);
  const invariants = await loadModule<typeof import('../tests/shell-invariants.ts')>(APP_ROOT, 'tests/shell-invariants.ts', CORE_SOURCE);
  const tree = mkdtempSync(path.join(tmpdir(), 'covered-base-'));
  try {
    extractBase(facts.BASE_COMMIT, tree);
    const base = await loadModule<typeof import('../src/shell.ts')>(path.join(tree, 'apps/building-shell'), 'src/shell.ts', path.join(tree, 'packages/core/src/index.ts'));
    const sampled = new Set(roofs.CLASS_68.map(f => f.name));
    const fixtures: Record<string, FixtureFacts> = {};
    const threw: string[] = [];
    for (const f of roofs.GOLDEN) {
      try {
        const b = await base.buildShellDetailed(f);
        const {mesh} = b.union;
        fixtures[f.name] = facts.factsOfBuild(b, b.shell, invariants.componentGenera(mesh), sampled.has(f.name) ? facts.sampleTopGrid(mesh, facts.gridOver(mesh)) : undefined);
      } catch (e) {
        threw.push(`${f.name}: ${errorMessage(e)}`);
      }
    }
    writeFileSync(path.join(APP_ROOT, 'tests', 'covered-baseline.json'), prettyJson(facts.BaselineSchema.parse({commit: facts.BASE_COMMIT, fixtures})), 'utf8');
    console.log(`wrote ${Object.keys(fixtures).length} fixtures; the base threw on ${threw.length}${threw.map(t => `\n  ${t}`).join('')}`);
  } finally {
    rmSync(tree, {recursive: true, force: true});
  }
}

main().catch((e: unknown) => {
  console.error(`export-covered-baseline: ${errorMessage(e)}`);
  process.exit(1);
});
