# Radio check between two places: design for M6

Written 25 December 2026. The owner said yes to a radio check in M6 that same day (11:18 UTC): advice and no promise, first whether hills are in the way, then an estimate of the signal, and that only if it passes tests against measurements. There will be no physical test with radios (owner, 11:19 UTC). Shared decisions section 2 item 19 makes this file binding on M6. Where the M6 plan and this file differ on the radio check, this file wins.

## 1. What it is, and what it is not

The planner chooses two places and types the radio's figures. The application says what the ground does to the link, on the map, in the height profile and in the communications plan.

- **Advice.** The words are "likely works", "uncertain" and "likely blocked", and never "works". Every answer names what it does not know: woods, buildings, interference, the state of the set and its antenna.
- **The figures are the planner's.** The application ships no radio, power or sensitivity. Sample data is flagged fictional.
- **Not in scope:** a coverage map around a radio, relay planning, choice of frequencies, interference and jamming, satellite and short-wave sky-wave links, and any use by a run. M8 to M10 do not read it.

## 2. Step 1: the ground

Needs two places, an antenna height above the ground for each, and the frequency.

- The heights along the line come from M2's profile. The radio line runs over an earth of 4/3 of its radius (8,495 km), which is the usual value for radio and differs from the one for light (`TER-CURV-V1`).
- At each station the clearance is compared with the radius of the first Fresnel zone, the space around the line that the signal needs: `R1 = 550 · √(d1 · d2 / (f · (d1 + d2)))`, R1 in metres, d1 and d2 in kilometres to the two ends, f in MHz (ITU-R P.526, section 2.1). The answer is decided by the station with the smallest ratio of clearance to R1.

| Ground | When | Words |
|---|---|---|
| Clear | The ratio is at least 0.6 everywhere (ITU-R P.526, section 2.3) | "The ground leaves the link free." |
| Partly in the way | The ratio is between 0 and 0.6 | "The ground cuts into the space that the signal needs." |
| In the way | The line itself meets the ground | "A hill is in the way, 1840 m from A, 35 m above the line." |

- The margin of M2 for the error of the heights applies: a ratio that changes its row within that margin is said to be uncertain.
- **Step 1 says nothing about whether the radios work.** At low frequencies the zone is wide and the signal bends over hills. Known answer: 50 MHz over 10 km gives R1 = 123 m in the middle, so two hand-held sets on flat ground are never "clear", and a hill in the way does not prove that the link fails. "Likely works" and "likely blocked" need step 2. This is a named assumption, `RADIO-GROUND-V1`.

## 3. Step 2: the signal

- **Model:** the Irregular Terrain Model (ITM, also called Longley-Rice) of the US National Telecommunications and Information Administration, point-to-point mode, <https://github.com/NTIA/itm>. It takes 20 MHz to 20 GHz, antennas from 0.5 m to 3,000 m, and distances over 1 km. Outside these limits, and whenever it returns an error, only step 1 answers. Its warnings are shown in words.
- **Licence:** works of the agency's employees have no copyright in the United States, and elsewhere it grants a free right to use, change and distribute. A changed work carries a notice with its date, and the agency is credited. The licence list and the notices file get an entry.
- **Code:** ported to TypeScript in `packages/terrain/src/radio/`, with the functions of `det-math` in place of `Math`. No library and no kernel: one link is one short calculation. The reference is the example set that comes with the source (`p2p.csv` with `pfls.csv`), to 0.1 dB.
- **What the planner types:** frequency, power, antenna height at both ends, antenna gain, and the weakest signal that the receiver needs. Without the last one there is a loss in decibels and no answer in words, and the card says so. A field without a value is "not given", never a default.
- **From loss to words:** `spare = power + gains − loss − needed signal`. "Likely works" when the spare signal is above the upper edge of the uncertain band, "likely blocked" when it is below the lower edge, else "uncertain". The band comes from the measurements of section 4 and is no guess. Named assumption: `RADIO-SIGNAL-V1`.

## 4. The test that decides whether step 2 ships

Radios are not tried in the field, so published measurements are the only evidence.

1. **Data:** the agency's old measurements, <https://its.ntia.gov/data/legacy-radio-propagation-data/>. First choice: summer 1968, 230 and 415.9 MHz, antennas under 3 m, more than 145 paths of 2 to 45 km in hilly, rocky ground. Second: 1963 and 1964, 30 to 300 MHz, in plains, mountains and hills. Before use their terms are read, since the page states none, and it is checked that the places of both ends are given well enough. The data stays out of the repository unless the terms allow it; a script fetches it.
2. **Heights** come from a pack built for those areas, of the same kind as the planners' packs, so that the error of the heights is part of the result.
3. **Two halves.** The paths are split before anybody looks at a result. The first half sets the uncertain band. The second half is used once, as the test.
4. **It passes** when, in the second half and in each frequency group, at least 90 % of the "likely works" links did reach the needed signal and at least 90 % of the "likely blocked" ones did not, and no more than half of all links are "uncertain". These three figures are a proposal. The owner confirms them before the test is run; they are not changed after it.
5. **If it fails,** or if the data cannot be used, step 2 is not built into the application. Step 1 stays, and the owner is told with the figures.

What the test cannot show is written in `docs/assumptions/radio.md` and on the card: the measurements are old, come from the United States, and hold little of woods and towns; no radio of the planner was tried.

## 5. Data

Radio links are planning records of scenario version 4: `planning/radio-links.json`, integers only.

```ts
export const RadioEnd = z.strictObject({ at: LatLonE8, name: UserText(60),
  antennaCm: z.int().min(50).max(300_000) });                    // UNITS: centimetres above the ground
export const RadioLink = z.strictObject({ id: Id, name: UserText(60), a: RadioEnd, b: RadioEnd,
  frequencyKhz: z.int().min(20_000).max(20_000_000),
  powerMw: z.int().min(1).max(1_000_000).nullable(),             // null = not given
  gainsCdb: z.int().min(-10_000).max(10_000).nullable(),         // UNITS: 0.01 dB, both antennas and cables together
  neededCdbm: z.int().min(-20_000).max(0).nullable() });         // UNITS: 0.01 dBm, the weakest signal that is enough
```

The result is worked out again and never stored. `v3-to-v4` adds no file; a scenario without links has none.

## 6. Screens

A mockup for the owner comes before any code (M06-T26).

- "Radio check from here" in the menu of a place and of a drawn point, by mouse, touch and keyboard, like the sight line of M2. The card holds the figures, the answer and the profile, with the radio line and the zone it needs drawn on it.
- The three rows of section 2 and the three answers of section 3 differ by word, shape and colour. In 3D the line stands in the air like the sight line.
- The communications plan (`comms-plan`) lists the links with their figures, the answer and what it does not know. The links join its inputs hash.
- English and Greek, in the coordinate system that the planner chose.

## 7. Tests

Inside M6's allowance of 60; M06-T00 says so if they do not fit. Each row is one parameterised test.

| Guards | Test |
|---|---|
| `hot:los` | Step 1 known answers: R1 of 123 m (50 MHz, 5 km and 5 km); a flat, a cut and a blocked line; A to B equals B to A |
| `exit` | The port against `p2p.csv`, to 0.1 dB; an input outside the limits gives step 1 alone |
| `exit` | The three answers at the edges of the band; a figure that is not given yields no words |
| `format` | `radio-links.json` round trip; a frequency or height outside the limits is refused |

The measurement of section 4 is a script with a report in `docs/progress/`, not a test of `pnpm check`. The journey E2E-1 of M6 opens one radio check.

## 8. Work in M6

| Task | Work |
|---|---|
| T26 | Mockup for the owner; step 1, its card and the file format |
| T27 | The port of the model and the measurement of section 4; report to the owner, who decides on step 2 |
| T28 | Step 2 on the card, if T27 passed; the links in the communications plan |
