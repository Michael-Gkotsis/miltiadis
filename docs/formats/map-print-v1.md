# Map print settings, version 1

What the print window was set to. It is the entry `print.json` of a project file (`docs/plans/map-projects.md` section 2): class `map`, outside the content hash, absent until something is printed.

Written and read by the application. Schema: `packages/domain/src/schemas/print.ts`, `PrintSettings`; an unknown field or another version is refused.

| Field | Values | Meaning |
|---|---|---|
| `kind`, `schemaVersion` | `map-print`, 1 | What the file is |
| `paper`, `turn` | `a4` or `a3`; `wide` or `tall` | The paper, and whether its long side lies or stands |
| `scale` | 5000, 10000, 25000, 50000, 100000, 250000 | Denominator of the scale |
| `across`, `down` | 1 to 5 | Sheets from west to east and from north to south |
| `centre` | `latE8`, `lonE8` | Middle of all sheets together, WGS 84, in 10^-8 degree |
| `title` | up to 80 characters | Title of the map |
| `drawings`, `lighterHills`, `signs` | true or false | Drawings and sight lines; lighter shading; explanation of the signs |

The marking belongs to the project. The layers and the coordinate system are those of the map at the time of printing, so neither is kept here.
