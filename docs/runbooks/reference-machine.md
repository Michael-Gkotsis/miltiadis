# Runbook: a run on the reference machine

For the owner. It needs no knowledge of the code. The reference machine is the AMD Ryzen 7 3700U laptop with Pop!_OS 22.04 (shared decisions 3.5).

**Partly tried on that laptop.** The full probe ran there on 23 December 2026. A benchmark run then stopped at the cold-start case (`could not be asked to quit`); a case that fails is now recorded and the others still run. The commands of M1 were tried on a cloud VM without graphics only. Times marked "estimate" are not measured on the laptop. Correct this page after the next run.

## What you get
One result file with every figure of M0 and M1, committed as the benchmark baseline through a pull request, and the gate table in that pull request. With a new hardware profile (step 6), also the profile and the restated budgets. A run counts as evidence only when the files are committed and the gate table is in the pull request.

## How long (estimates)
- First time: about 1 hour 15 minutes. Later runs: about 45 minutes.

## Run it yourself or with the agent
- **Alone:** follow the steps below in a terminal.
- **With the agent:** in the Claude desktop app on the laptop, open Settings, Claude Code, Remote Control, turn it on and add the `miltiadis` folder. Then ask the agent in the project to follow this runbook on the laptop. Without the desktop app, run `claude remote-control` in the folder. You still do steps 2 and 4 yourself.

## 1. Set up (once)
```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl git xz-utils build-essential
git clone <address from the repository's GitHub page> miltiadis
cd miltiadis
git switch milestone/m1          # or main, once M1 is merged
bash ci/setup.sh
```
`ci/setup.sh` installs the pinned Node, pnpm and Rust (estimate: 15 to 30 minutes, most of it building two Rust tools). It ends with `setup: ok`. If it printed `run: export PATH=...`, run that line in this terminal, and again in every new terminal. Then:
```bash
pnpm install --frozen-lockfile
node packages/app/node_modules/electron/install.js
```
On later runs do only `git switch`, `git pull`, `bash ci/setup.sh` and the two commands above.

## 2. Get the sample pack (once)
The pan and zoom, pack-open and measure figures are those of the public sample pack `sample-public-01`. The repository does not hold it. Ask the agent in the project for `sample-public-01.tpack.zip`, then:
```bash
mkdir -p ~/miltiadis-packs
unzip -o ~/Downloads/sample-public-01.tpack.zip -d ~/miltiadis-packs
grep -m 1 contentHash ~/miltiadis-packs/sample-public-01.tpack/manifest.json
```
The last line begins `a32700d5` for the zip, and `ae54f156` for a pack built since M2, which also holds the heights for analysis. Without the zip, build the pack as [its data card](../../packs/sample-public-01.md) says.

## 3. Prepare the laptop
1. Plug in the mains adapter and leave it plugged in until step 8 is done.
2. Set the power profile to **Balanced** (menu at the top right). `system76-power profile` shows which one is active.
3. Settings, Power: set Screen Blank to Never and automatic suspend to Off.
4. Close every other application: browser, mail, chat, the file sync, the software updater.
5. Leave the laptop alone for 5 minutes.

## 4. Build the application
```bash
pnpm package:e2e
```
Estimate: a few minutes. It ends without an error and creates `packages/app/out/package/e2e/linux-unpacked/`.

## 5. Run the full hardware probe
Skip this step and the next when the profile of 23 December 2026 still holds: go to step 7. If `bench --ref` then says `the profile ids differ`, the system or Electron was updated: come back here.
```bash
./packages/app/out/package/e2e/linux-unpacked/miltiadis
```
1. Wait for the map. Click the version button (`v…: About and diagnostics`). Do not use Ctrl+Alt+D: the desktop may take it to show itself.
2. Click **Run hardware probe** (not **Run quick probe**). It takes about 8 minutes. Do not use the laptop meanwhile.
3. Wait for `Finished · the profile is in the data folder`. The dialog must say `On mains power`.
4. Close the application. Do not run the quick probe afterwards: it replaces the full profile.

## 6. Record the profile and build again
The benchmarks refuse to run on a machine whose profile is not committed. Do this on a new branch:
```bash
git switch -c reference-run/m1
cp ~/.config/Miltiadis/hardware-profile.json packages/tools/src/bench/baselines/reference.hardware-profile.json
pnpm exec prettier --write packages/tools/src/bench/baselines/reference.hardware-profile.json
git add packages/tools/src/bench/baselines/reference.hardware-profile.json
git commit -m "chore(bench): record the reference machine's hardware profile"
pnpm package:e2e
```
The second build is needed because the application must be built from the commit you have checked out. If `git commit` asks who you are, follow the two `git config` lines it prints.

Look into the file before you push: it holds hardware names, and no user name, computer name or folder path. The repository is public.

## 7. Run the benchmarks and the gate
The derating factor needs at least three quick-probe profiles of the cloud machine that runs the checks. Ask the agent in the project for them: each run of the `journeys` part of `ci/full-check.sh` on its machine leaves one, `test-results/full-check/hardware-profile-*.json`. Ask for the latest five (three at least) and put them into a folder outside the repository:
```bash
mkdir -p ~/miltiadis-cloud
mv ~/Downloads/hardware-profile-*.json ~/miltiadis-cloud/
```
If you downloaded them with the browser, close it again, wait 5 minutes, then, without touching the laptop, its mouse included (application windows open and close by themselves):
```bash
pnpm bench --ref --pack ~/miltiadis-packs/sample-public-01.tpack --cloud ~/miltiadis-cloud/*.json
pnpm bench:gate --ref
```
`bench --ref` runs every case of M0 and M1 and writes one result file, `bench-results/<run>.json`. It takes about 30 to 45 minutes (estimate; R-1000 is about 15 of them) and ends with a table. When a case fails, the others still run; the run ends with `bench: FAILED` and the reasons, which it also writes to `bench-results/<run>.failures.txt`. The budgets of a failed case then fail the gate with `no result`.

`bench:gate --ref` prints a table (id, value, budget, baseline, verdict) and takes seconds. **Keep that table**: it goes into the pull request. On the first run the baseline column is empty, and the `ci-ratio` rows (`hash.*`, `geo.*` timings) say `not evaluated (no base)`: that is correct here.

To look at the M1 cases alone, which does not count as a run: `pnpm bench m1 --pack ~/miltiadis-packs/sample-public-01.tpack` (about 25 minutes, estimate). `pnpm bench m2` does the same for M2 (about 6 minutes, estimate; the first run also makes a grid of made-up terrain, 120 MB under `node_modules/.cache/`).

The frame figures count every frame of a scripted movement (M0's pan, M1's pan and zoom, R-1000), a frame over 100 ms too; the result names how many were over 100 ms (`gapsOver100Ms`). The rows `map.r1000.*` are recorded and have no limit: copy them into the empty table of [R-1000 at M1](../performance/r1000-M1.md) in the same pull request.

This repository no longer measures the second and third start (ADR-0041). The M0 run still to do on the laptop measures them: it uses commit 8d0a67b, through the script that the owner has.

## 8. Save the results and open the pull request
Run the gate (step 7) **before** you copy the baseline, or the run is compared with itself. If you skipped steps 5 and 6, run `git switch -c reference-run/m1` first.
```bash
cp "$(ls -t bench-results/*.json | head -n 1)" packages/tools/src/bench/baselines/M1.ryzen7-3700u.json
pnpm tools probe:report packages/tools/src/bench/baselines/reference.hardware-profile.json --cloud ~/miltiadis-cloud/*.json
pnpm tools docs:index
pnpm exec prettier --write packages/tools/src/bench/baselines
git add packages/tools/src/bench/baselines docs/performance docs/INDEX.md
git commit -m "chore(bench): add the baseline of the M1 run on the reference machine"
git push -u origin reference-run/m1
```
`probe:report` prints the probe report (copy it too) and writes `docs/performance/budgets-restated-M0.md`. Open the pull request on GitHub with the gate table, the report and the lines that `bench` printed above its calibration line in its description.

## When something fails
| What you see | What to do |
| --- | --- |
| `setup: ...` and a stop | Read the line: it names what is missing or wrong. Fix it and run `bash ci/setup.sh` again; it is safe to repeat. |
| `The SUID sandbox helper binary was found, but is not configured correctly` | Stop and send the message to the agent. Do not turn the sandbox off. |
| No map, or `Graphics` shows Software or none | Stop and tell the agent: the reference machine must draw with its Radeon graphics (M0 plan 4.9). |
| `The probe stopped at: <step>` | Click **Export diagnostics** and give the file to the agent. |
| Probe says `On battery` | Plug in the adapter and run the full probe again. |
| `the reference profile is not committed yet` | Do steps 5 and 6. |
| `this is not the reference machine: the profile ids differ` | The system or Electron was updated since the profile was recorded. Do steps 5 and 6 again and say so in the pull request. |
| `the packaged application is of commit ...` | Run `pnpm package:e2e`. |
| `probe.derating left out: ...` | Give `--cloud` at least three quick-probe profiles (step 7) and run `bench --ref` again. |
| `bench: FAILED` and reasons at the end of `bench` | Keep `bench-results/<run>.failures.txt` and send it to the agent with what the terminal printed. A start that would not quit is described there process by process. |
| `bench --ref: name the sample pack with --pack` or `the pack is ..., not sample-public-01` | Do step 2 and give its folder to `--pack`. |
| A row says `FAIL` in the gate table | That is a result, not a mistake in the steps. Do not repeat the run until it passes. Save the files as in step 8 and report the row. If something else was running on the laptop, say so, and repeat the run once. |

## Not covered
There is no hosted CI to run on the laptop (ADR-0043). Windows has no reference machine: its timings are reported and do not gate.
