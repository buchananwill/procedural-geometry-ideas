// Covered-storey roofs prediction 48: every difference in the golden set, base to head, attributed by fixture to one prediction of the group. Each list names the fixtures
// whose difference that prediction explains, and `tests/covered-predictions.test.ts` holds each fixture's measured difference to what its prediction allows.
// The base is the golden set's fixtures built at `BASE_COMMIT`; the head, built with crickets off (prediction 57's change is held apart, `CRICKET_ATTRIBUTION`).
import type {ShellFixture} from '../src/fixture.ts';
import {FixtureFacts, edgeChanges, faceChanges, rawPartChanges, reachChanges} from './covered-facts.ts';
import {isSingleStorey, platesFewerThanStanding} from './covered-roofs.ts';

/** The predictions of the group that explain a fixture's difference: 58 and 68 change the visible shell, 54 cures a conflict and cuts hidden geometry, 50 and 67 change only hidden geometry, and 'report' only the report's new fields. */
export const PREDICTIONS = ['58', '68', '54', '50', '67', 'report'] as const;

export type Prediction = typeof PREDICTIONS[number];

/** The golden fixtures each prediction explains. Every golden fixture the base built is in exactly one list. */
export const ATTRIBUTION: Readonly<Record<Prediction, readonly string[]>> = {
  // Prediction 58: the upper storey emerges and the lower S gable is clipped off the wall top it covers.
  '58': [
    'NarrowUpperStorey', 'NarrowUpperStoreyGabled', 'PortNarrowUpper300', 'PortNarrowUpperGabled300', 'PortPokeOut250', 'PortPokeOut300',
  ],
  // Prediction 68: a storey with fewer plate Rings than Rings standing on it changes shape over its plate Rings' plan.
  '68': [
    'Court5Seed1h300', 'Court16Seed1h250', 'Court14Seed7h250', 'SplitCourt1Seed1h250',
  ],
  // Prediction 54: the Wall-over-Gable conflict the lower gable caused is cured, and the gable piece it contested is cut.
  '54': [
    'TallerUpper', 'StoreyRingConflictSwapped', 'U8Seed6h300', 'BuriedRise',
  ],
  // Prediction 50: a single-storey fixture's wedge ends early, so a raw part or a rise's reach shortens and the visible shell is equal.
  '50': [
    'ThreeRingConflict', 'ThreeRingConflictFileReversed', 'MidWallRise', 'RiseBeforeTStem', 'FlushTSwapped', 'AdjacentRises',
    'CourtyardRiseFacingWing', 'FlatTopRise', 'RiseFacingRiseWall', 'RiseBeforeTStemBarRisen',
  ],
  // Prediction 67: a multi-storey fixture's raw parts are cut or ended and the visible shell is equal.
  '67': [
    'Overhang', 'OverhangApexOnEave', 'Bridge', 'BridgeOverBlock', 'ValleyWings', 'StoreyRingConflict', 'FlushOverReflex300', 'FlushOverReflex250',
    'Seed2Fuzz109h300', 'Seed2Fuzz109h250', 'Seed3Fuzz3h300', 'Seed3Fuzz3h250', 'Seed4Fuzz134h300', 'UpperUJoinedByEdgeContact',
    'StoreyRingConflictFileReversed', 'ApexEdge5', 'BridgeOverBlockAt45', 'OverhangCappedRise', 'SetBackCappedRise', 'GableBesideHip',
    'GableBesideHipSouthWing',
  ],
  // Only the report's new fields (`swallowed`, `stranded`, `pointSinks`: predictions 58 and 59, decision 77) differ.
  report: [
    'ValleyWingsPierced', 'SingleStoreyT', 'DefaultChalet', 'Courtyard', 'FlushRingConflict', 'FlushRingConflictSwapped', 'OverlapRingConflict',
    'OverlapRingConflictSwapped', 'PitchRingConflict', 'PitchRingConflictSwapped', 'ThreeRingConflictSwapped', 'DistantRingConflict',
    'DistantRingConflictSwapped', 'HoleRingConflict', 'HoleRingConflictSwapped', 'BandPitchConflict', 'BandPitchConflictSwapped', 'Seed4Fuzz134h250',
    'FullWingsProbe', 'OffCentreCourtyard', 'GapAligned1', 'GapOffset1', 'SplitBandMixedPitch', 'SplitBand45', 'SplitBandAllGable75', 'GablePitchL',
    'AsymmetricLScrambled', 'SB400-600B100S500g60r024', 'FlushRingConflictFileReversed', 'OverlapRingConflictFileReversed',
    'PitchRingConflictFileReversed', 'BandPitchConflictFileReversed', 'DistantRingConflictFileReversed', 'HoleRingConflictFileReversed',
    'CourtyardAt22.5-45s', 'CourtyardJutSwapped', 'CornerRise', 'FlushT', 'CourtyardRiseOnOuterWall', 'TruncatedRise', 'RiseFacingGabledWall',
    'RiseRunsToFarGable', 'OppositeGablesT65', 'OppositeGablesT75', 'OppositeGablesTCovered', 'OppositeGablesTUnequal', 'GableOnSharedWall',
    'CourtyardWingsBothSides', 'CourtyardJutWing', 'TwoCourtyards', 'CourtyardInCourtyard', 'CourtL', 'JutMidWall', 'BandRunsOnPastWing',
    'BandRunsOnPastWingMirrorY', 'JutAlignedS', 'JutAlignedN', 'JutBelowWing', 'JutBelowWingMirrorY', 'TwoHolesProbe', 'TwoCourtyardsDraft',
    'CourtL-draft',
  ],
};

/** The golden fixtures that place a cricket (prediction 57): the second stage of the comparison, crickets on against crickets off. */
export const CRICKET_ATTRIBUTION: readonly string[] = [
  'NarrowUpperStorey', 'NarrowUpperStoreyGabled', 'BridgeOverBlock', 'PortNarrowUpper300', 'PortNarrowUpperGabled300', 'PortPokeOut300',
  'PortPokeOut250', 'FlushOverReflex300', 'FlushOverReflex250', 'Seed2Fuzz109h300', 'Seed2Fuzz109h250', 'Seed3Fuzz3h300', 'Seed3Fuzz3h250',
  'Seed4Fuzz134h300', 'Seed4Fuzz134h250', 'UpperUJoinedByEdgeContact', 'Court5Seed1h300', 'Court16Seed1h250', 'SplitBandAllGable75',
  'Court14Seed7h250', 'SplitCourt1Seed1h250', 'BridgeOverBlockAt45', 'OverhangCappedRise', 'GableBesideHip',
];

/**
 * The golden fixtures whose crickets add a conflict (BSA.D461, F11), class 8 of the cricket-residuals note: a cricket's Cheek lies on the plane of another face and the other
 * wins. A fixture's crickets add none unless it is listed, and each listed fixture's add one or more.
 */
export const CRICKET_CONFLICT_ATTRIBUTION: readonly string[] = ['Seed2Fuzz109h300', 'Seed2Fuzz109h250', 'Seed3Fuzz3h300', 'Seed3Fuzz3h250', 'SplitBandAllGable75'];

/** The one golden fixture that threw at the base, and the change of another spec that cured it: no prediction of this group explains it (`G5.86h250`, Cell removal decision 52). */
export const CURED_BY_CELL_REMOVAL: readonly string[] = ['G5.86h250'];

/** How a fixture's build differs from its base's, as prediction 48 attributes it: the visible shell, the conflicts, and the hidden geometry (raw parts and the top storey's rises' reach). */
export interface Difference { visible: string[]; conflicts: {base: readonly string[]; head: readonly string[]}; hidden: string[] }

/** The difference of a head fixture's facts (built crickets off) from its base's. */
export const differenceOf = (base: FixtureFacts, head: FixtureFacts): Difference => ({
  visible: [...faceChanges(base.faces, head.faces), ...edgeChanges(base.edgeLengths, head.edgeLengths)],
  conflicts: {base: base.conflicts, head: head.conflicts},
  hidden: [...rawPartChanges(base.rawParts, head.rawParts), ...reachChanges(base.topRises, head.topRises)],
});

/** What a prediction's attribution requires of a fixture's difference, each requirement a line where the difference breaks it. */
export function attributionViolations(prediction: Prediction, f: ShellFixture, {visible, conflicts, hidden}: Difference): string[] {
  const wallOverGable = (lines: readonly string[]): boolean => lines.some(line => /: Wall storey \d+ .* over Gable storey \d+/.test(line));
  const requirements: Record<string, boolean> = {
    'a storey with fewer plate Rings than Rings standing': platesFewerThanStanding(f).length > 0,
    'a single-storey fixture': isSingleStorey(f),
    'a multi-storey fixture': !isSingleStorey(f),
    'a visible shell that differs': visible.length > 0,
    'a visible shell that is equal': visible.length === 0,
    'conflicts that fall': conflicts.head.length < conflicts.base.length,
    'conflicts that are equal': conflicts.head.length === conflicts.base.length && conflicts.head.every(conflict => conflicts.base.includes(conflict)),
    'a Wall-over-Gable conflict that is cured': wallOverGable(conflicts.base) && !wallOverGable(conflicts.head),
    'hidden geometry that differs': hidden.length > 0,
    'hidden geometry that is equal': hidden.length === 0,
  };
  const required: Record<Prediction, string[]> = {
    '58': ['a visible shell that differs', 'conflicts that fall', 'a Wall-over-Gable conflict that is cured'],
    '68': ['a storey with fewer plate Rings than Rings standing', 'a visible shell that differs', 'conflicts that fall'],
    '54': ['a visible shell that is equal', 'conflicts that fall', 'a Wall-over-Gable conflict that is cured', 'hidden geometry that differs'],
    '50': ['a single-storey fixture', 'a visible shell that is equal', 'conflicts that are equal', 'hidden geometry that differs'],
    '67': ['a multi-storey fixture', 'a visible shell that is equal', 'conflicts that are equal', 'hidden geometry that differs'],
    report: ['a visible shell that is equal', 'conflicts that are equal', 'hidden geometry that is equal'],
  };
  return required[prediction].filter(what => !requirements[what]).map(what => `${f.name}: prediction ${prediction} explains ${what}, and the fixture has not`);
}
