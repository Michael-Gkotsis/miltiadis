/**
 * The fields of a drawing of this application inside a file of another format, so that it comes back as it
 * was (`docs/plans/map-finish.md` section 3).
 *
 * @remarks
 * Owns: the key `md`, its version, and one field as one named text (`md.<field>`), as KML and GPX hold it.
 * Does not own: which fields a drawing has; whoever reads them checks them against its schema.
 * Runs in: every runtime. No DOM, no Node imports.
 */

type Fields = Readonly<Record<string, unknown>>;

export const OWN_KEY = 'md';
export const OWN_VERSION = 1;
const PREFIX = `${OWN_KEY}.`;

/** The fields as names and texts, the version first; none for null. */
export const ownText = (own: Fields | null): ReadonlyMap<string, string> =>
  new Map(
    own === null
      ? []
      : [
          [`${PREFIX}v`, String(OWN_VERSION)],
          ...Object.entries(own).map(
            ([key, value]) => [`${PREFIX}${key}`, JSON.stringify(value)] as const,
          ),
        ],
  );

/** The fields among `texts`; null when there are none, or of another version, or damaged. */
export function ownFields(texts: ReadonlyMap<string, string>): Fields | null {
  if (texts.get(`${PREFIX}v`) !== String(OWN_VERSION)) return null;
  try {
    return Object.fromEntries(
      [...texts]
        .filter(([key]) => key.startsWith(PREFIX) && key !== `${PREFIX}v`)
        .map(([key, value]) => [key.slice(PREFIX.length), JSON.parse(value) as unknown]),
    );
  } catch {
    return null;
  }
}
