// The golden set at the covered-storey roofs branch's base, as `covered-baseline.json` commits it, and the fixtures that set holds.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import type {ShellFixture} from '../src/fixture.ts';
import {BaselineSchema, FixtureFacts} from './covered-facts.ts';
import {GOLDEN} from './covered-roofs.ts';
import {found} from './test-builds.ts';

/** The baseline: every golden fixture that built at the base, measured by `scripts/export-covered-baseline.ts`. */
export const BASELINE = BaselineSchema.parse(JSON.parse(readFileSync(fileURLToPath(new URL('./covered-baseline.json', import.meta.url)), 'utf8')));

/** The golden fixtures the base built, which the baseline holds. */
export const IN_BASE: readonly ShellFixture[] = GOLDEN.filter(f => f.name in BASELINE.fixtures);

/** The golden fixtures the base did not build: each threw there. */
export const NOT_IN_BASE: readonly ShellFixture[] = GOLDEN.filter(f => !(f.name in BASELINE.fixtures));

/** A fixture's baseline facts; a fixture the base never built is an error. */
export const baseOf = (f: ShellFixture): FixtureFacts => found(BASELINE.fixtures[f.name], `base shell of ${f.name}`);
