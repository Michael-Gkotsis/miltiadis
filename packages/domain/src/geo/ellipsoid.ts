/**
 * The reference ellipsoids and the constants of Krüger's series for each (M1 plan 4.2, 4.13).
 *
 * @remarks
 * Owns: the `Ellipsoid` record, `WGS84`, `GRS80` and `INTERNATIONAL_1924`.
 * Does not own: the projection (`transverse-mercator.ts`), the geodesic (`geodesic.ts`); shifts between
 * datums (`datum.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Every derived value is a literal: the double nearest to the exact value, which follows from the
 * semi-major axis and the inverse flattening alone. The series are those of Karney, "Transverse
 * Mercator with an accuracy of a few nanometers" (2011), equations 35 and 36, to the sixth power of the
 * third flattening n. `transverse-mercator.test.ts` computes each literal again with whole numbers.
 */

/** An ellipsoid of revolution with the constants that the projection and the geodesic need. */
export interface Ellipsoid {
  /** Semi-major axis, in metres. */
  readonly semiMajorM: number;
  /** Semi-minor axis, in metres. */
  readonly semiMinorM: number;
  /** Flattening f. */
  readonly flattening: number;
  /** Eccentricity e, and its square. */
  readonly eccentricity: number;
  readonly eccentricitySquared: number;
  /** Radius of the circle whose quarter is as long as the ellipsoid's quarter meridian, in metres. */
  readonly rectifyingRadiusM: number;
  /** Krüger's alpha 1 to 6: from the conformal to the rectifying coordinates. */
  readonly forwardSeries: readonly number[];
  /** Krüger's beta 1 to 6: from the rectifying to the conformal coordinates. */
  readonly inverseSeries: readonly number[];
}

/** WGS 84 (EPSG:7030): a = 6,378,137 m, 1/f = 298.257223563. */
export const WGS84: Ellipsoid = {
  semiMajorM: 6_378_137,
  semiMinorM: 6356752.314245179,
  flattening: 0.003352810664747481,
  eccentricity: 0.0818191908426215,
  eccentricitySquared: 0.006694379990141317,
  rectifyingRadiusM: 6367449.145823415,
  forwardSeries: [
    0.0008377318206244698, 7.608527773572309e-7, 1.1976455033294525e-9, 2.4291706072013587e-12,
    5.711757677865804e-15, 1.4911177312583892e-17,
  ],
  inverseSeries: [
    0.0008377321640579486, 5.905870152220203e-8, 1.6734826652839968e-10, 2.1647980400627059e-13,
    3.7879780461686053e-16, 7.2487488906941545e-19,
  ],
};

/** GRS 1980 (EPSG:7019), the ellipsoid of GGRS87: a = 6,378,137 m, 1/f = 298.257222101. */
export const GRS80: Ellipsoid = {
  semiMajorM: 6_378_137,
  semiMinorM: 6356752.314140356,
  flattening: 0.003352810681182319,
  eccentricity: 0.08181919104281579,
  eccentricitySquared: 0.006694380022900788,
  rectifyingRadiusM: 6367449.145771047,
  forwardSeries: [
    0.0008377318247285514, 7.608527848149475e-7, 1.1976455209422673e-9, 2.429170654841013e-12,
    5.711757817902033e-15, 1.49111777518708e-17,
  ],
  inverseSeries: [
    0.0008377321681620353, 5.9058702103689595e-8, 1.6734826899173422e-10, 2.1647980825651297e-13,
    3.787978139134214e-16, 7.248749104244058e-19,
  ],
};

/** International 1924 (EPSG:7022), the ellipsoid of ED50: a = 6,378,388 m, 1/f = 297. */
export const INTERNATIONAL_1924: Ellipsoid = {
  semiMajorM: 6_378_388,
  semiMinorM: 6356911.9461279465,
  flattening: 0.003367003367003367,
  eccentricity: 0.08199188997902977,
  eccentricitySquared: 0.006722670022333322,
  rectifyingRadiusM: 6367654.500057584,
  forwardSeries: [
    0.0008412759910035645, 7.673066923431764e-7, 1.2129199580323863e-9, 2.470573041173905e-12,
    5.8337180333681245e-15, 1.529458106547336e-17,
  ],
  inverseSeries: [
    0.0008412763388164485, 5.956193574768614e-8, 1.6948457397299186e-10, 2.201736273957214e-13,
    3.8689447135421094e-16, 7.435132398192255e-19,
  ],
};
