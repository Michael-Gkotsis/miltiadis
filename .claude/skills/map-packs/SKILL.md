---
name: map-packs
description: Build terrain packs (.tpack map packs) for one or more areas from public data and hand them over. Use when someone asks for a map pack, a map of a place, or test packs.
---
1. Run `bash ci/workspace.sh` in a fresh session, then `source ~/.local/share/miltiadis-tools/env.sh` in each new shell.
2. Look for the area with `bash packs/make.sh --list`. If it is not there, add a row as `packs/README.md` says. A side is at most 100 km, so ask for about 94; split larger ground into packs that overlap and say so. The repository is public: a place that says something about real plans or units goes in a file outside it, given with `--areas`.
3. Run `bash packs/make.sh --to <folder> <area>...` with every area in one call, in the background with its output in a file: a small area takes minutes, a 100 km one much longer. In a project thread the folder is `/mnt/project-files/map-packs`. After a cut, run the same command again; it goes on where it stopped. After a change of a row, add `--again`. An area fetched before is built from the same data; `OVERTURE_RELEASE=<release>` fetches another release.
4. An area is finished when its line `packs: <area>: ... built in` is there, after `pack verify: ok`. Then run `bash packs/look.sh --out <folder> <zip>...`: it opens each in the application and takes two pictures (at most 14 packs a call; after a change of the application run `pnpm package:e2e` first). Look at them yourself: verify proves the files, not that the map reads well.
5. Hand over the zips. Say which area each covers, that it is for testing and not for navigation, that the elevation is a 30 m surface model, and how to load them: unzip side by side into one folder, then **Open…**, **Add library folder…** once.
6. Commit new rows of `packs/areas.json`. Never commit a pack or its inputs. A change to the pack format, the build configuration or `ci/gdal.lock` is an owner decision.
