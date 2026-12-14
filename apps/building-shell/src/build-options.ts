// Covered-storey roofs decision 35 (BSA.D431): a build's options. Declared here, below `union.ts` and `shell.ts`, which both take
// them, and `shell.ts` re-exports them as the spec's roster has it.

/** A build's options. Off, `crickets` places none, and the build is its first union. */
export interface BuildOptions { crickets: boolean }

export const DEFAULT_BUILD_OPTIONS: Readonly<BuildOptions> = Object.freeze({crickets: true});
