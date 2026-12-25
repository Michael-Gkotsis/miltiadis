---
name: installers
description: Build the Windows and Linux installers, check them and hand them over. Use when the owner asks for new builds, or a milestone or fix is ready to be tried.
---
1. Run `bash ci/workspace.sh` in a fresh session, then `source ~/.local/share/miltiadis-tools/env.sh` in each new shell.
2. Run `pnpm check`, then commit and push. The script refuses changes that are not committed or pushed, so the files can always be built again. It does not run `pnpm check` and does not ask for its result: a green one on this commit is yours to make sure of.
3. Run `bash ci/installers.sh --to <folder> --name "Test <n>" --with docs/demos/<milestone>-demo.md`, in the background with its output in a file. `--name` is for a build that the owner tries: the application shows it in its corner and the files carry it. In a project thread the folder is `/mnt/project-files/<milestone>-build/test-version-<n>`, a new one each time: a file that is attached again under its old name reaches the owner as the old copy. When the parts passed already on this commit and only the hand-over failed, add `--built`.
4. It is finished at `installers: ok: commit ...`. On a failure fix the cause and run it again; never copy files by hand past a failed part. If it was stopped midway, run `git checkout -- docs/spikes/M0-spike-report.linux.json`, a report the offline part rewrites, and, if `/opt/Miltiadis` is there, `apt-get remove --yes miltiadis`: the package part installs the `.deb` to try it.
5. Attach the setup zip and the `.deb`, the only two that the owner wants for now (24 December 2026); the AppImage and the portable zip are made with `--portable`, only when the owner asks. Never attach the bare `.exe`, which the owner cannot download. Say what changed, the commit, and that the Windows files were built but not started here. The files are not signed, so Windows warns at the first start.
6. This is not the check before a merge. That is `pnpm check:full`, every part.
