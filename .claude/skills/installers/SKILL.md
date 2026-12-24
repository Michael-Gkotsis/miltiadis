---
name: installers
description: Build the Windows and Linux installers and portable versions, check them and hand them over. Use when the owner asks for new builds, or a milestone or fix is ready to be tried.
---
1. Run `bash ci/workspace.sh` in a fresh session, then `source ~/.local/share/miltiadis-tools/env.sh` in each new shell.
2. Commit and push first; `pnpm check` must be green on that commit. The script refuses anything else, so the files can always be built again.
3. Run `bash ci/installers.sh --to <folder> --with docs/demos/<milestone>-demo.md`, in the background with its output in a file. In a project thread the folder is `/mnt/project-files/<milestone>-build/installers`. When the parts passed already on this commit and only the hand-over failed, add `--built`.
4. It is finished at `installers: ok: commit ...`. On a failure fix the cause and run it again; never copy files by hand past a failed part. If it was stopped midway, run `git checkout -- docs/spikes/M0-spike-report.linux.json`, a report the offline part rewrites.
5. Attach the setup zip, the portable zip, the AppImage and the `.deb`; never the bare `.exe`, which the owner cannot download. Say what changed, the commit, and that the Windows files were built but not started here. The files are not signed, so Windows warns at the first start.
6. This is not the check before a merge. That is `pnpm check:full`, every part.
