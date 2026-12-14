// List helpers shared across the pipeline.

/** A range of numbers, `lo` to `hi`: a stretch of a line, a run of depths, a span of heights. */
export interface Interval { lo: number; hi: number }

/** The distinct values of `values`, lowest first: the stops a line is cut at. */
export const sortedUnique = (values: Iterable<number>): number[] => [...new Set(values)].sort((p, q) => p - q);

/** `items` cut into maximal runs of neighbours, where `joins(previous, next)` holds between every two neighbours of a run. */
export function runsOf<T>(items: readonly T[], joins: (previous: T, next: T) => boolean): T[][] {
  const runs: T[][] = [];
  for (const item of items) {
    const run = runs[runs.length - 1];
    if (run && joins(run[run.length - 1], item)) run.push(item);
    else runs.push([item]);
  }
  return runs;
}
