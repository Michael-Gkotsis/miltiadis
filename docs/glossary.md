# Glossary

The domain terms that comments, names and screens use (STD-CMT-14). The Greek column is for the owner's
glossary and stays empty until the owner fills it. The Greek words of the map part are in
[el-terms.csv](glossary/el-terms.csv), one for each thing: `owner` marks those that the owner has approved,
`provisional` those that wait for it. The messages and the guide use these words; a shorter form stands only where there is little room, such as «Υψόμ.» in the status bar or «Θάμνοι» on a printed sheet.

| Term | Meaning | Greek |
|---|---|---|
| MGRS | Military Grid Reference System: a position as UTM zone, latitude band, two letters of a 100 km square, then easting and northing in the square. The digits are cut, not rounded, so a reference names the square that holds the point | |
| Grid bearing | A direction counted clockwise from grid north, the north of the grid lines of the chosen coordinate system | |
| True bearing | A direction counted clockwise from true north, the direction of the North Pole along the meridian | |
| Magnetic bearing | A direction counted clockwise from magnetic north, where a compass needle points | |
| Convergence | The angle between grid north and true north at a place, east positive: true = grid + convergence | |
| Declination | The angle between magnetic north and true north at a place, east positive: magnetic = true - declination. It changes over the years; the application takes it from the World Magnetic Model 2025 | |
| Mil | A unit of angle, 6,400 to the full circle: 1,000 m away, one mil is about 1 m wide | |
| Sight line | The straight line from an eye at A to a target at B, over the ground and what stands on it | |
| Viewshed | All places within a range that can be seen from one place | |
| Dead ground | Places within the range of a viewshed that cannot be seen from its place | |
| Clearance | The gap between a sight line and what lies under it; the smallest one along the line decides | |
| True scale | A height profile drawn with heights as large as lengths; otherwise the card says how many times larger heights are drawn | |
| Required target height | How high above the ground a target must be to be seen from a place | |
| Uncertain (marginal) | Seen or hidden by a gap that is within half the vertical error of the heights, so that the data cannot tell for certain | |
| Vertical error | How far the heights of a source are off, as the root mean square of its errors | |
| Blocking surface | What stops a sight line: the ground alone, the ground with buildings, or the ground with buildings and trees | |
| Pyramid | The same heights at several cell sizes, each twice the one before | |
| Virtual tile | Heights at a finer cell size than the data has, made from the coarser ones; it adds no detail | |
| Patch (better heights) | Heights of a part of a pack from another source, which count before those of the pack | |
| Seam | The edge of a patch, where its heights meet those of the pack; the application states by how much they differ | |
