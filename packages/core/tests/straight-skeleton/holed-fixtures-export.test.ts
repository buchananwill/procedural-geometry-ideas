/*
 * THE HOLED FIXTURES' EXPORT (BSA.D476). The 21 fixtures of `HOLED_TEST_POLYGONS` are committed as one JSON file of
 * plain data, `packages/test-fixtures/data/holed-fixtures.json`, for a consumer that cannot import TypeScript (the C++
 * port's conformance tests). This file generates it and holds it byte for byte: run it with HOLED_FIXTURES_WRITE=1 to
 * rewrite the file; otherwise a stale file fails.
 *
 *  - Each fixture is keyed by its export's name, read from the module's own exports by identity, never typed.
 *  - A `weights` key appears only where the fixture states weights (`mirrored()` sets `weights: undefined`: not stated).
 *  - Every number is written by `JSON.stringify`, the shortest text that parses back to the same double.
 *  - A coordinate or weight that is not finite, or is negative zero, is refused, naming its fixture.
 *  - The file is read back and every number is held `Object.is`-equal to the live fixture's.
 */
import {readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import * as fixtureModule from '@proc-geo/test-fixtures';
import {HOLED_TEST_POLYGONS} from '@proc-geo/test-fixtures';
import type {HoledTestPolygon} from '@proc-geo/test-fixtures';

const DATA_FILE = resolve(__dirname, '../../../test-fixtures/data/holed-fixtures.json');
const SCHEMA = 'proc-geo/holed-fixtures@1';

interface Point {
    x: number;
    y: number;
}

/** A roster member paired with the name of the export that holds it. */
interface NamedFixture {
    constName: string;
    fixture: HoledTestPolygon;
}

/** Each roster member with the one export holding it, matched by identity. Zero or two exports break loudly. */
function namedRoster(roster: readonly HoledTestPolygon[], exports: Readonly<Record<string, unknown>>): NamedFixture[] {
    return roster.map(fixture => {
        const holders = Object.keys(exports).filter(key => exports[key] === fixture);
        if (holders.length !== 1) {
            throw new Error(`fixture "${fixture.name}" is held by ${holders.length} exports (${holders.join(', ')}); expected exactly one`);
        }
        return {constName: holders[0], fixture};
    });
}

/** The text of one number, refusing what JSON cannot carry. `owner` names the fixture or support export. */
function numberText(value: number, owner: string, where: string): string {
    if (!Number.isFinite(value)) {
        throw new Error(`${owner}: ${where} is ${value}, which JSON cannot carry`);
    }
    if (Object.is(value, -0)) {
        throw new Error(`${owner}: ${where} is negative zero, which JSON cannot carry`);
    }
    return JSON.stringify(value);
}

/** A ring of vertices, one `{x, y}` per line at `indent`. */
function ringText(vertices: readonly Point[], owner: string, where: string, indent: string): string {
    const lines = vertices.map((v, i) =>
        `${indent}  {"x": ${numberText(v.x, owner, `${where}[${i}].x`)}, "y": ${numberText(v.y, owner, `${where}[${i}].y`)}}`);
    return `[\n${lines.join(',\n')}\n${indent}]`;
}

/** A weights array on one line. */
function weightsText(weights: readonly number[], owner: string, where: string): string {
    return `[${weights.map((w, i) => numberText(w, owner, `${where}[${i}]`)).join(', ')}]`;
}

/** One fixture's entry: `name`, `outline`, `weights` where stated, `holes`, each hole `vertices` and `weights` where stated. */
function entryText(constName: string, fixture: HoledTestPolygon): string {
    const owner = `${constName} (${fixture.name})`;
    const parts: string[] = [
        `      "name": ${JSON.stringify(fixture.name)}`,
        `      "outline": ${ringText(fixture.outline, owner, 'outline', '      ')}`,
    ];
    if (fixture.weights !== undefined) {
        parts.push(`      "weights": ${weightsText(fixture.weights, owner, 'weights')}`);
    }
    const holes = fixture.holes.map((hole, h) => {
        const fields = [`          "vertices": ${ringText(hole.vertices, owner, `holes[${h}].vertices`, '          ')}`];
        if (hole.weights !== undefined) {
            fields.push(`          "weights": ${weightsText(hole.weights, owner, `holes[${h}].weights`)}`);
        }
        return `        {\n${fields.join(',\n')}\n        }`;
    });
    parts.push(`      "holes": [\n${holes.join(',\n')}\n      ]`);
    return `    ${JSON.stringify(constName)}: {\n${parts.join(',\n')}\n    }`;
}

/** The whole file's text: schema, fixtures in roster order, support. Ends with one newline. */
function exportText(roster: readonly NamedFixture[], f1Hole: readonly Point[], hTheta: number): string {
    const fixtures = roster.map(({constName, fixture}) => entryText(constName, fixture)).join(',\n');
    const support = [
        `    "HOLED_F1_HOLE": ${ringText(f1Hole, 'HOLED_F1_HOLE', 'vertices', '    ')}`,
        `    "HOLED_H_THETA": ${numberText(hTheta, 'HOLED_H_THETA', 'value')}`,
    ].join(',\n');
    return `{\n  "schema": ${JSON.stringify(SCHEMA)},\n  "fixtures": {\n${fixtures}\n  },\n  "support": {\n${support}\n  }\n}\n`;
}

const ROSTER = namedRoster(HOLED_TEST_POLYGONS, fixtureModule);
const LIVE_TEXT = exportText(ROSTER, fixtureModule.HOLED_F1_HOLE, fixtureModule.HOLED_H_THETA);

const WRITING = Boolean(process.env.HOLED_FIXTURES_WRITE);
if (WRITING) {
    writeFileSync(DATA_FILE, LIVE_TEXT, 'utf8');
}

/** Hold two doubles `Object.is`-equal, with the place named. */
function expectSameNumber(actual: unknown, expected: number, where: string): void {
    if (typeof actual !== 'number' || !Object.is(actual, expected)) {
        throw new Error(`${where}: file has ${String(actual)}, fixture has ${expected}`);
    }
}

function expectSameRing(actual: Point[], expected: readonly Point[], where: string): void {
    expect(Object.keys(actual)).toHaveLength(expected.length);
    expected.forEach((v, i) => {
        expect(Object.keys(actual[i])).toEqual(['x', 'y']);
        expectSameNumber(actual[i].x, v.x, `${where}[${i}].x`);
        expectSameNumber(actual[i].y, v.y, `${where}[${i}].y`);
    });
}

function expectSameWeights(actual: number[] | undefined, expected: readonly number[] | undefined, where: string): void {
    if (expected === undefined) {
        expect(actual).toBeUndefined();
        return;
    }
    expect(actual).toBeDefined();
    expect(actual).toHaveLength(expected.length);
    expected.forEach((w, i) => expectSameNumber(actual![i], w, `${where}[${i}]`));
}

describe('holed fixtures export (BSA.D476)', () => {
    it('holds the 21 roster members, each matched to exactly one export', () => {
        expect(HOLED_TEST_POLYGONS).toHaveLength(21);
        expect(ROSTER.map(r => r.constName)).toEqual(Object.keys(JSON.parse(LIVE_TEXT).fixtures));
        expect(new Set(ROSTER.map(r => r.constName)).size).toBe(21);
    });

    it('breaks loudly on a roster member with no export or with two', () => {
        const orphan: HoledTestPolygon = {name: 'Orphan', outline: [], holes: []};
        expect(() => namedRoster([orphan], {})).toThrow(/Orphan.*0 exports/);
        expect(() => namedRoster([orphan], {A: orphan, B: orphan})).toThrow(/Orphan.*2 exports/);
    });

    it('refuses a non-finite coordinate or weight and a negative zero, naming the fixture', () => {
        const base = (): HoledTestPolygon => ({name: 'Specimen', outline: [{x: 0, y: 0}], holes: [{vertices: [{x: 1, y: 1}]}]});
        const text = (fixture: HoledTestPolygon) => entryText('SPECIMEN', fixture);
        expect(() => text(base())).not.toThrow();
        for (const bad of [NaN, Infinity, -Infinity]) {
            const outline = base();
            outline.outline[0].x = bad;
            expect(() => text(outline)).toThrow(/SPECIMEN \(Specimen\).*outline\[0\]\.x/);
            const hole = base();
            hole.holes[0].vertices[0].y = bad;
            expect(() => text(hole)).toThrow(/SPECIMEN \(Specimen\).*holes\[0\]\.vertices\[0\]\.y/);
            const weighted = base();
            weighted.weights = [bad];
            expect(() => text(weighted)).toThrow(/SPECIMEN \(Specimen\).*weights\[0\]/);
            const holeWeighted = base();
            holeWeighted.holes[0].weights = [bad];
            expect(() => text(holeWeighted)).toThrow(/SPECIMEN \(Specimen\).*holes\[0\]\.weights\[0\]/);
        }
        const negativeZero = base();
        negativeZero.outline[0].y = -0;
        expect(() => text(negativeZero)).toThrow(/SPECIMEN \(Specimen\).*negative zero/);
    });

    it('commits the file byte for byte as the live fixtures generate it', () => {
        expect(readFileSync(DATA_FILE, 'utf8')).toBe(LIVE_TEXT);
        expect(LIVE_TEXT.endsWith('}\n')).toBe(true);
        expect(LIVE_TEXT.endsWith('\n\n')).toBe(false);
        expect(LIVE_TEXT.includes('\r')).toBe(false);
    });

    it('reads back with every number Object.is-equal to the live fixture\'s', () => {
        const parsed = JSON.parse(readFileSync(DATA_FILE, 'utf8')) as {
            schema: string;
            fixtures: Record<string, {name: string; outline: Point[]; weights?: number[]; holes: {vertices: Point[]; weights?: number[]}[]}>;
            support: {HOLED_F1_HOLE: Point[]; HOLED_H_THETA: number};
        };
        expect(Object.keys(parsed)).toEqual(['schema', 'fixtures', 'support']);
        expect(parsed.schema).toBe(SCHEMA);
        expect(Object.keys(parsed.fixtures)).toEqual(ROSTER.map(r => r.constName));
        for (const {constName, fixture} of ROSTER) {
            const entry = parsed.fixtures[constName];
            expect(entry.name).toBe(fixture.name);
            expect(Object.keys(entry)).toEqual(fixture.weights === undefined ? ['name', 'outline', 'holes'] : ['name', 'outline', 'weights', 'holes']);
            expectSameRing(entry.outline, fixture.outline, `${constName}.outline`);
            expectSameWeights(entry.weights, fixture.weights, `${constName}.weights`);
            expect(entry.holes).toHaveLength(fixture.holes.length);
            fixture.holes.forEach((hole, h) => {
                expect(Object.keys(entry.holes[h])).toEqual(hole.weights === undefined ? ['vertices'] : ['vertices', 'weights']);
                expectSameRing(entry.holes[h].vertices, hole.vertices, `${constName}.holes[${h}].vertices`);
                expectSameWeights(entry.holes[h].weights, hole.weights, `${constName}.holes[${h}].weights`);
            });
        }
        expect(Object.keys(parsed.support)).toEqual(['HOLED_F1_HOLE', 'HOLED_H_THETA']);
        expectSameRing(parsed.support.HOLED_F1_HOLE, fixtureModule.HOLED_F1_HOLE, 'HOLED_F1_HOLE');
        expectSameNumber(parsed.support.HOLED_H_THETA, fixtureModule.HOLED_H_THETA, 'HOLED_H_THETA');
    });
});
