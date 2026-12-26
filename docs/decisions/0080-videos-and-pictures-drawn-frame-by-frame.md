---
status: accepted
date: 2026-12-25
decision-makers: Michael Gkotsis (owner)
source: owner's words and card "Build the studio inside M2, or right after it?", 25 December 2026, 12:27 to 12:43 UTC; M2 plan section 1.11, T100 to T108
---
# Draw each frame of a video anew and write WebM and MP4 with our own small writers

## Context and Problem Statement
The owner wants a studio in the map part of the application: drawings appear in an order, a route fills up along its direction, things change and leave, the view moves, and the result is saved as a video or as pictures. M12 (clips of a run) and M14 (videos of tactics) plan a video export too. How is a video made, and in which files?

## Considered Options
- (a) Record the screen while the studio plays (`MediaRecorder`).
- (b) Draw each frame for its own moment, wait until it is complete, encode it with WebCodecs, and write the file with a library (Mediabunny).
- (c) As (b), with file writers of our own.

## Decision Outcome
Option (c). A recording loses frames on a slow machine, and the target machine is one; a frame that is drawn for its moment is complete, however long it takes. Mediabunny is under the MPL-2.0, which is outside the licence list. The two writers hold one track each and are small.

- **Files:** VP9 in WebM, which is free, and H.264 in MP4, which opens nearly everywhere. Both encoders come with Electron and need no network.
- **MP4 and patents:** H.264 is patented. The owner accepted MP4 beside WebM on the card; its licence position is settled before the first release. This takes the place of "only when the owner enables it" in the M12 plan. The choice of format is one list in `shared/video`, so MP4 can be left out without a change elsewhere.
- **Time:** whole milliseconds and shares in 65,536ths, worked out in `domain` (`studio/timeline.ts`). The same moment always gives the same frame.
- **What is worked out:** a sight line that turns to another target is asked for the place of each frame, and slopes for all views of the video at once. A frame waits for its answers; if one fails, no file is saved, rather than one that says less than the map (owner's card "Leave out changing a sight line inside a video?", 26 December 2026: "Build it in M2").
- **To disk:** one channel, `export:video`, takes the file in pieces. The file carries its name only when it is complete.
- **Pictures:** PNG in 2D and 3D. SVG in 2D only: the drawings as shapes over the map as a picture. In 3D the hills hide parts of the lines, which shapes on a page cannot say.
- **Credits:** the sources of the map stand on every video and picture, as the licences of the data ask.
- **M12 and M14** use this writer and the fixed-size map, and build none of their own.

### Consequences
- Good, because a video is as smooth from a slow laptop as from a fast one, and no dependency is added.
- Bad, because a long video in 3D takes long on a machine without a graphics card: 1 to 2 seconds a frame in the first measurement of the 3D map.
- Bad, because two file formats are ours to keep right. They are used for one track with an even pace, and nothing reads foreign files with them.

### Confirmation
`video-files.test.ts` reads both files back by the rules of their standards; `timeline.test.ts` holds the times; `video-file.test.ts` holds the saving. The studio journey (T106) writes a video in the packaged application.
