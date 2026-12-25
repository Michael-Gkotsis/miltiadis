# Radio check between two places: design for M6

Written 25 December 2026. The owner said yes to a radio check in M6 that same day (11:18 UTC): advice and no promise, first whether hills are in the way, then an estimate of the signal, and that only if it passes tests against measurements. There will be no physical test with radios (owner, 11:19 UTC). Shared decisions section 2 item 19 makes this file binding on M6. Where the M6 plan and this file differ on the radio check, this file wins.

## 1. What it is, and what it is not

The planner chooses two places and types the radio's figures. The application says what the ground does to the link, on the map, in the height profile and in the communications plan.

- **Advice.** The words are "likely works", "uncertain" and "likely blocked", and never "works". Every answer names what it does not know: woods, buildings, interference, the state of the set and its antenna.
- **The figures are the planner's.** The application ships no radio, power or sensitivity. Sample data is flagged fictional.
- **Not in scope:** a coverage map around a radio, relay planning, choice of frequencies, interference and jamming, satellite and short-wave sky-wave links, and any use by a run. M8 to M10 do not read it.

## 2. Step 1: the ground

Needs two places, an antenna height above the ground for each, and the frequency.

- The heights along the line are those of the bare ground, from M2's profile; buildings and trees are never counted, and the card says so. The radio line runs over an earth of 4/3 of its radius (4/3 of 6,371 km = 8,495 km), which is the usual value for radio and differs from the one for light (`TER-CURV-V1`).
- At each station between the two ends the clearance is compared with the radius of the first Fresnel zone, the space around the line that the signal needs: `R1 = 550 · √(d1 · d2 / (f · (d1 + d2)))`, R1 in metres, d1 and d2 in kilometres to the two ends, f in MHz (ITU-R P.526, section 2.1). The end stations are left out, since R1 is 0 there. The station with the smallest ratio of clearance to R1 decides.
- Links up to 50 km; a longer one is refused in words. Where stations are further apart than the cells of the heights, the highest ground between two stations counts.
- A line with missing heights gets no row; the card names the part without heights.

| Ground | Smallest ratio | Words |
|---|---|---|
| Clear | 0.6 or more (ITU-R P.526, section 2.3) | "The ground leaves the link free." |
| Partly in the way | 0 or more and below 0.6 | "The ground cuts into the space that the signal needs." |
| In the way | Below 0 | "A hill is in the way, 1840 m from A, 35 m above the line." |

- **Error of the heights.** The row is worked out twice, with every clearance lowered and raised by the margin that M2 uses for its sight lines (`TER-MARGIN`, the version in force). If the two rows differ, the card says "uncertain, within the error of the heights". If the pack states no error, the card says that.
- **Step 1 says nothing about whether the radios work.** At low frequencies the zone is wide and the signal bends over hills. Known answer: 50 MHz over 10 km gives R1 = 123 m in the middle, so two hand-held sets on flat ground are never "clear", and a hill in the way does not prove that the link fails. "Likely works" and "likely blocked" need step 2. Named assumption: `RADIO-GROUND-V1`.

## 3. Step 2: the signal

- **Model:** the Irregular Terrain Model (ITM, also called Longley-Rice) of the US National Telecommunications and Information Administration, point-to-point mode, <https://github.com/NTIA/itm>. It takes 20 MHz to 20 GHz and antennas from 0.5 m to 3,000 m, which the file format already enforces, and distances over 1 km. A link of 1 km or less, or an error of the model, gets step 1 alone; our code checks the distance, since the model only warns. Its warnings are shown in words.
- **Licence, for the owner to decide before T27 starts.** Works of the agency's employees have no copyright in the United States, and elsewhere it grants a free right to use, change and distribute, with credit and a dated notice of changes. But it gives no warranty and says: "This software is not intended to be used in any situation where a failure could cause risk of injury or damage to property." If the owner accepts, the sentence stands in `docs/assumptions/radio.md` and behind "What this does not know" on the card, and the licence list and the notices file get an entry. If not, T27 looks for another published model or step 2 falls away.
- **Code:** ported to TypeScript in `packages/terrain/src/radio/`. No library and no kernel: one link is one short calculation. The model is floating point, as the light data of M6 is: doubles with `+ − × ÷`, `sqrt` and `det-math` alone; powers and logarithms to base 10 are built from its `exp` and `log`, and complex numbers from pairs. The loss leaves the module as an integer in 0.01 dB. A `DETERMINISM:` comment says so.
- **Reference:** the example set that comes with the source (`p2p.csv` with `pfls.csv`), to 0.1 dB. The set is small, so T27 also compares the port once with the original C++ on 1,000 random profiles, outside `pnpm check`, and reports the result.
- **What the planner types:** frequency, antenna height at both ends, power, antenna gain, and the weakest signal that the receiver needs. Without power, gain or the needed signal there is a loss in decibels and no answer in words, and the card says which one is missing. A field without a value is "not given", never a default.
- **What the model fixes:** climate, refractivity of the air, polarisation (vertical), the two electrical figures of the ground, the mode of variability, the spacing of the profile, and time, location and situation at 50 %. T27 picks them with their sources before the paths of section 4 are split; the measurement uses the same ones, and the card lists them.
- **From loss to words:** `spare = power + gains − loss − needed signal`, power in dBm (10 · log10 of the power in mW), gains and loss in dB, needed signal in dBm. "Likely works" when the spare signal is above the upper edge of the uncertain band, "likely blocked" when it is below the lower edge, else "uncertain". The band comes from section 4.
- **Words only where it was tested.** Named assumption: `RADIO-SIGNAL-V1`.

| The link lies | The card shows |
|---|---|
| In the range of a group that passed (section 4) | The loss in decibels, and one of the three answers |
| In the range of a group that was tested and failed | Step 1 alone |
| In no tested range | The loss in decibels, marked "not tested here", and no answer in words |

## 4. The test that decides whether step 2 ships

Radios are not tried in the field, so published measurements are the only evidence.

1. **Data:** the agency's old measurements, <https://its.ntia.gov/data/legacy-radio-propagation-data/>. First choice: summer 1968, 230 and 415.9 MHz, antennas under 3 m, more than 145 paths of 2 to 45 km in hilly, rocky ground. Second: 1963 and 1964, 30 to 300 MHz, in plains, mountains and hills. Before use their terms are read, since the page states none, and it is checked that the places of both ends are given well enough. The data stays out of the repository unless the terms allow it; a script fetches it.
2. **Heights** come from a pack built for those areas, of the same kind as the planners' packs, so that the error of the heights is part of the result.
3. **Fixed before anybody looks at a result,** and confirmed by the owner:
   - The paths are split in two halves by transmitter site, by a rule that is written down first.
   - The needed signal is no part of the measurements, so each path is judged at five or more values of allowed loss that together cover the measured range.
   - The band is the 5th to the 95th percentile of measured minus calculated loss in the first half, one band for all frequencies.
   - An answer is right when "likely works" meets a measured loss at or below the allowed loss, or "likely blocked" one above it. The owner sees the chosen values of allowed loss, since very high and very low ones are easy to get right.
   - Frequency groups: below 100 MHz, 100 to 300 MHz, above 300 MHz. The range of a group runs from half its lowest to twice its highest measured frequency, cut at the limits of the group, and from the lowest to the highest distance and antenna height in its second half.
4. **It passes for a group** when, in the second half, at least 90 % of the "likely works" answers were right, at least 90 % of the "likely blocked" ones were right, and no more than half of all answers are "uncertain". A group with fewer than 20 different paths behind either kind of answer counts as not tested. The second half is used once.
5. **If no group passes,** or if the data cannot be used, step 2 is not built into the application. Step 1 stays, and the owner is told with the figures.

All figures of points 3 and 4 are proposals until the owner confirms them, and they are not changed after the test.

What the test cannot show is written in `docs/assumptions/radio.md` and on the card: the measurements are old, come from the United States, and hold little of woods and towns; no radio of the planner was tried.

## 5. Data

Radio links are planning records of scenario version 4: `planning/radio-links.json`, integers only. A link holds for every course of action.

```ts
export const RadioEnd = z.strictObject({ at: LatLonE8, name: UserText(60),
  antennaCm: z.int().min(50).max(300_000) });                    // UNITS: centimetres above the ground
export const RadioLink = z.strictObject({ id: RadioLinkId, name: UserText(60), a: RadioEnd, b: RadioEnd,
  frequencyKhz: z.int().min(20_000).max(20_000_000),
  powerMw: z.int().min(1).max(1_000_000).nullable(),             // null = not given
  gainsCdb: z.int().min(-10_000).max(10_000).nullable(),         // UNITS: 0.01 dB, both antennas and cables together
  neededCdbm: z.int().min(-20_000).max(0).nullable() });         // UNITS: 0.01 dBm, the weakest signal that is enough
export const RadioLinksFile = z.strictObject({
  kind: z.literal('scenario-radio-links'), schemaVersion: z.literal(1),
  links: collectionOf(RadioLink, 64) });                         // { byId, order } as the other v4 collections
```

The result is worked out again and never stored. The file is left out while there are no links, so `v3-to-v4` adds none.

## 6. Screens

A mockup for the owner comes before any code (M06-T26).

- "Radio check from here" in the menu of a place and of a drawn point, by mouse, touch and keyboard, like the sight line of M2. The card holds the figures, the answer and the profile, with the radio line and the zone it needs drawn on it.
- The three rows of section 2 and the three answers of section 3 differ by word, shape and colour. In 3D the line stands in the air like the sight line.
- The communications plan (`comms-plan`) lists the links with their figures, the answer and what it does not know. The answers reach its generator through a port, `RadioCheckCompute` in `domain/products`, with adapters in `app` and `tools`. Its inputs hash holds the links, the effective pack hash, `terrainModelVersion`, the kernel ABI version, the versions of the two radio assumptions and the chosen coordinate system, so that a new pack makes it stale. `CollectionKey` gains `radioLinks`, and `PRODUCT_FIELD_KEYS` the fields of a link, which T26 shows the owner together with the mockup.
- English and Greek, in the coordinate system that the planner chose.

## 7. Tests

Inside M6's allowance of 60; M06-T00 says so if they do not fit. Each row is one parameterised test.

| Guards | Test |
|---|---|
| `hot:los` | Step 1 known answers: R1 of 123 m (50 MHz, 5 km and 5 km); a flat, a cut and a blocked line; A to B equals B to A; missing heights give no row |
| `exit` | The port against `p2p.csv`, to 0.1 dB; a link of 1 km or less, or outside what was tested, gives no words |
| `exit` | The three answers at the edges of the band; a missing power, gain or needed signal gives none |
| `format` | `radio-links.json` round trip; a frequency or height outside the limits is refused |

The measurement of section 4 is a script with a report in `docs/progress/`, not a test of `pnpm check`. The journey E2E-1 of M6 opens one radio check.

## 8. Work in M6

| Task | Work |
|---|---|
| T26 | Mockup for the owner; step 1, its card and the file format |
| T27 | The owner's word on the licence, then the port. Stop for the owner before the measurement of section 4 is run (its figures) and after its report (whether step 2 ships) |
| T28 | The links with the ground answer in the communications plan. The three answers, there and on the card, only if T27 passed and the owner said yes |
