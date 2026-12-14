// The areas the NarrowUpperStorey family builds (covered-storey roofs predictions 54 and 58): storey 0's S gable is
// clipped off the stretch storey 1 covers, so it stands as two rises, one at each end of y = 0.

/** One rise's Gable front on y = 0: 200 cm wide and 100 tan 60 degrees high. */
export const RISE_FRONT_CM2 = 10000 * Math.sqrt(3);

/** Storey 0's two Gable faces on y = 0: the rises' fronts over x 0 to 200 and 400 to 600. */
export const RISE_FRONTS_CM2 = 2 * RISE_FRONT_CM2;

/** Storey 1's Wall faces on y = 0, flush over the covered stretch, 200 cm wide and one storey tall. */
export const UPPER_WALL_ON_Y0_CM2 = 50000;

/** Each of storey 1's Wall faces on x = 200 and x = 400, standing on the lower storey's rises. */
export const UPPER_WALL_ON_SIDE_CM2 = 18042.2;

/**
 * Storey 1's Roof area: 45570.66 less the 5822.93 cm2 the cricket between the two roofs covers (covered-storey roofs decision 26, BSA.D433): the cricket on
 * y = 164.711 from x = 235.29 to 364.71, its ridge at x = 300 under the lower of the two roofs' peaks (349.9) and its rakes at 45.4 degrees.
 */
export const UPPER_ROOF_CM2 = 39747.73;

/** NarrowUpperStoreyGabled's storey-1 Gable on y = 0. */
export const UPPER_GABLE_CM2 = 10000;
