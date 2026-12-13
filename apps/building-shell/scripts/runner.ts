// What the package's export scripts share: the app's root, and a module of a tree loaded through Vite's module runner with the core-source alias restated.
// The runner does not read `configFile` (journal manual, decision 150, F7), and the pipeline must measure core's source, never its `dist/`.
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import type {InlineConfig} from 'vite';

/** The app's root: `apps/building-shell`. */
export const APP_ROOT = fileURLToPath(new URL('..', import.meta.url));

/** The module `file` of the app rooted at `appRoot`, its `@proc-geo/core` import resolved to `coreSource`. */
export async function loadModule<M>(appRoot: string, file: string, coreSource: string): Promise<M> {
  const {runnerImport} = await import('vite');
  const config: InlineConfig = {root: appRoot, logLevel: 'error', resolve: {alias: [{find: /^@proc-geo\/core$/, replacement: coreSource}]}};
  return (await runnerImport<M>(path.join(appRoot, file), config)).module;
}
