// Spec decision 29: the toggle state, as pure transitions.
import {describe, expect, it} from 'vitest';
import {DEFAULT_BUILD_OPTIONS} from '../src/build-options.ts';
import {keepStoreys} from '../src/viewer/draft.ts';
import {
  LAYER_KEYS, makeToggles, setCrickets, setLayer, setRaw, setStorey, visibleStoreys, withStoreys,
} from '../src/viewer/toggles.ts';

describe('toggle state', () => {
  it('starts with faces and Edges on, vertices and raw off, every storey shown', () => {
    const t = makeToggles([0, 1, 2]);
    expect(t.layers).toEqual({faces: true, edges: true, vertices: false});
    expect(t.raw).toBe(false);
    expect([...visibleStoreys(t)].sort()).toEqual([0, 1, 2]);
  });

  it('has a switch for each of faces, Edges and vertices', () => {
    expect([...LAYER_KEYS].sort()).toEqual(['edges', 'faces', 'vertices']);
  });

  it('sets each layer on its own and leaves the others', () => {
    for (const key of LAYER_KEYS) {
      const t = makeToggles([0]);
      const flipped = setLayer(t, key, !t.layers[key]);
      expect(flipped.layers[key]).toBe(!t.layers[key]);
      for (const other of LAYER_KEYS.filter(k => k !== key)) expect(flipped.layers[other]).toBe(t.layers[other]);
    }
  });

  it('does not mutate the state it is given', () => {
    const t = makeToggles([0, 1]);
    const before = JSON.stringify(t);
    setLayer(t, 'faces', false);
    setStorey(t, 1, false);
    setRaw(t, true);
    expect(JSON.stringify(t)).toBe(before);
  });

  it('hides and shows one storey', () => {
    const t = setStorey(makeToggles([0, 1]), 1, false);
    expect([...visibleStoreys(t)]).toEqual([0]);
    expect([...visibleStoreys(setStorey(t, 1, true))].sort()).toEqual([0, 1]);
  });

  it('ignores a storey the fixture does not hold', () => {
    const t = makeToggles([0, 1]);
    expect(setStorey(t, 5, false)).toBe(t);
  });

  it('switches raw mode', () => {
    expect(setRaw(makeToggles([0]), true).raw).toBe(true);
  });

  it('starts with crickets on, the build option\'s default (covered-storey roofs decision 35)', () => {
    expect(makeToggles([0]).crickets).toBe(DEFAULT_BUILD_OPTIONS.crickets);
    expect(makeToggles([0]).crickets).toBe(true);
  });

  it('switches crickets on its own, without mutating the state it is given', () => {
    const t = makeToggles([0, 1]);
    const off = setCrickets(t, false);
    expect(off.crickets).toBe(false);
    expect({...off, crickets: true}).toEqual(t);
    expect(t.crickets).toBe(true);
    expect(setCrickets(off, true)).toEqual(t);
  });

  it('a new fixture, and a rebuilt one, keep the crickets choice', () => {
    const off = setCrickets(makeToggles([0, 1]), false);
    expect(withStoreys(off, [0, 1, 2]).crickets).toBe(false);
    expect(keepStoreys(off, [0, 2]).crickets).toBe(false);
  });

  it('a new fixture keeps the layer choices and shows every one of its storeys', () => {
    const t = setStorey(setRaw(setLayer(makeToggles([0, 1]), 'vertices', true), true), 1, false);
    const next = withStoreys(t, [0, 1, 2]);
    expect(next.layers.vertices).toBe(true);
    expect(next.raw).toBe(true);
    expect([...visibleStoreys(next)].sort()).toEqual([0, 1, 2]);
  });
});
