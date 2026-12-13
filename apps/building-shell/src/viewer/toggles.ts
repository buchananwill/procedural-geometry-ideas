// Spec decision 29: the viewer's toggles as plain immutable state. Layers, one switch per storey and raw mode.
import {DEFAULT_BUILD_OPTIONS} from '../build-options.ts';

export const LAYER_KEYS = ['faces', 'edges', 'vertices'] as const;
export type LayerKey = typeof LAYER_KEYS[number];

export interface ToggleState {
  layers: Readonly<Record<LayerKey, boolean>>;
  /** Spec decision 29's raw mode: every raw part before the union, drawn as a translucent ghost. */
  raw: boolean;
  /** Storey index to shown. */
  storeys: Readonly<Record<number, boolean>>;
  /** Covered-storey roofs decision 35 (BSA.D431): the build option the shown fixture is built with; on by default. */
  crickets: boolean;
}

export const DEFAULT_LAYERS: Readonly<Record<LayerKey, boolean>> = {faces: true, edges: true, vertices: false};

const allShown = (storeys: readonly number[]): Record<number, boolean> => Object.fromEntries(storeys.map(s => [s, true]));

/** Every layer at its default, raw off, crickets on, every storey in `storeys` shown. */
export function makeToggles(storeys: readonly number[]): ToggleState {
  return {layers: {...DEFAULT_LAYERS}, raw: false, storeys: allShown(storeys), crickets: DEFAULT_BUILD_OPTIONS.crickets};
}

/** The same layer and raw choices over a new fixture's storeys, every storey shown. */
export const withStoreys = (state: ToggleState, storeys: readonly number[]): ToggleState => ({...state, storeys: allShown(storeys)});

export const setLayer = (state: ToggleState, key: LayerKey, on: boolean): ToggleState =>
  ({...state, layers: {...state.layers, [key]: on}});

export const setRaw = (state: ToggleState, on: boolean): ToggleState => ({...state, raw: on});

export const setCrickets = (state: ToggleState, on: boolean): ToggleState => ({...state, crickets: on});

/** A storey this fixture does not hold is ignored. */
export function setStorey(state: ToggleState, storey: number, on: boolean): ToggleState {
  if (!(storey in state.storeys)) return state;
  return {...state, storeys: {...state.storeys, [storey]: on}};
}

/** The storeys currently shown. */
export const visibleStoreys = (state: Pick<ToggleState, 'storeys'>): Set<number> =>
  new Set(Object.entries(state.storeys).filter(([, on]) => on).map(([s]) => Number(s)));
