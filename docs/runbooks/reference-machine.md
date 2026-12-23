# Runbook: a run on the reference machine

For the owner. It needs no knowledge of the code. The reference machine is the AMD Ryzen 7 3700U laptop with Pop!_OS 22.04 (shared decisions 3.5).

**Not yet tried on that laptop.** The commands were tried on a cloud VM with Ubuntu only. Times marked "estimate" are not measured on the laptop. Correct this page after the first run.

## What you get
Three files, committed through a pull request: the laptop's hardware profile, the benchmark baseline and the restated budgets. A run counts as evidence only when they are committed and the gate table is in the pull request.

## How long (estimates)
- First time: about 1 hour. Later runs: about 30 minutes.

## Run it yourself or with the agent
- **Alone:** follow the steps below in a terminal.
- **With the agent:** in the Claude desktop app on the laptop, open Settings, Claude Code, Remote Control, turn it on and add the `miltiadis` folder. Then ask the agent in the project to follow this runbook on the laptop. Without the desktop app, run `claude remote-control` in the folder. You still do steps 2 and 4 yourself.

## 1. Set up (once)
```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl git xz-utils build-essential
git clone <address from the repository's GitHub page> miltiadis
cd miltiadis
git switch milestone/m0          # or main, once M0 is merged
bash ci/setup.sh
```
`ci/setup.sh` installs the pinned Node, pnpm and Rust (estimate: 15 to 30 minutes, most of it building two Rust tools). It ends with `setup: ok`. If it printed `run: export PATH=...`, run that line in this terminal, and again in every new terminal. Then:
```bash
pnpm install --frozen-lockfile
node packages/app/node_modules/electron/install.js
```
On later runs do only `git switch`, `git pull`, `bash ci/setup.sh` and the two commands above.

## 2. Prepare the laptop
1. Plug in the mains adapter and leave it plugged in until step 6 is done.
2. Set the power profile to **Balanced** (menu at the top right). `system76-power profile` shows which one is active.
3. Settings, Power: set Screen Blank to Never and automatic suspend to Off.
4. Close every other application: browser, mail, chat, the file sync, the software updater.
5. Leave the laptop alone for 5 minutes.

## 3. Build the application
```bash
pnpm package:e2e
```
Estimate: a few minutes. It ends without an error and creates `packages/app/out/package/e2e/linux-unpacked/`.

## 4. Run the full hardware probe
```bash
./packages/app/out/package/e2e/linux-unpacked/miltiadis
```
1. Wait for the map. Click the version button (`v…: About and diagnostics`). Do not use Ctrl+Alt+D: the desktop may take it to show itself.
2. Click **Run hardware probe** (not **Run quick probe**). It takes about 8 minutes. Do not use the laptop meanwhile.
3. Wait for `Finished · the profile is in the data folder`. The dialog must say `On mains power`.
4. Close the application. Do not run the quick probe afterwards: it replaces the full profile.

## 5. Record the profile and build again
The benchmarks refuse to run on a machine whose profile is not committed. Do this on a new branch:
```bash
git switch -c reference-run/m0
cp ~/.config/Miltiadis/hardware-profile.json packages/tools/src/bench/baselines/reference.hardware-profile.json
pnpm exec prettier --write packages/tools/src/bench/baselines/reference.hardware-profile.json
git add packages/tools/src/bench/baselines/reference.hardware-profile.json
git commit -m "chore(bench): record the reference machine's hardware profile"
pnpm package:e2e
```
The second build is needed because the application must be built from the commit you have checked out. If `git commit` asks who you are, follow the two `git config` lines it prints.

Look into the file before you push: it holds hardware names, and no user name, computer name or folder path. The repository is public.

## 6. Run the benchmarks and the gate
The derating factor needs at least three quick-probe profiles of the CI cloud machine. On GitHub: Actions, open a recent finished run (workflow `pr`, `main`, `full` or `nightly`) on `milestone/m0` or `main`, and under Artifacts download `hardware-profile-linux-…`. Do this for the latest five runs (three at least). Unpack each zip into its own folder outside the repository:
```bash
mkdir -p ~/miltiadis-cloud
unzip ~/Downloads/<first>.zip -d ~/miltiadis-cloud/1      # and so on: 2, 3, 4, 5
```
Downloading uses the browser: close it again, wait 5 minutes, then, without touching the laptop (application windows open and close by themselves):
```bash
pnpm bench --ref --cloud ~/miltiadis-cloud/*/hardware-profile.json
pnpm bench:gate --ref
```
`bench --ref` takes about 5 to 10 minutes (estimate) and ends with a table and `bench: written to bench-results/<run>.json`. `bench:gate --ref` prints a table (id, value, budget, baseline, verdict) and takes seconds. **Keep that table**: it goes into the pull request. On the first run the baseline column is empty, and the three `hash.*` speed rows say `not evaluated (no base)`: that is correct here.

Then measure the second and third start, which the hardware profile does not hold (spike S-13; application windows open and close by themselves for about a minute):
```bash
pnpm package
pnpm spike S-13
git restore docs/spikes
```
**Keep the record that it prints** for the pull request. The last command leaves the committed spike report, which is the cloud machine's, as it was.

## 7. Save the results and open the pull request
Run the gate (step 6) **before** you copy the baseline, or the run is compared with itself.
```bash
cp "$(ls -t bench-results/*.json | head -n 1)" packages/tools/src/bench/baselines/M0.ryzen7-3700u.json
pnpm tools probe:report packages/tools/src/bench/baselines/reference.hardware-profile.json --cloud ~/miltiadis-cloud/*/hardware-profile.json
pnpm tools docs:index
pnpm exec prettier --write packages/tools/src/bench/baselines
git add packages/tools/src/bench/baselines docs/performance docs/INDEX.md
git commit -m "chore(bench): add the M0 baseline and restated budgets"
git push -u origin reference-run/m0
```
`probe:report` prints the probe report (copy it too) and writes `docs/performance/budgets-restated-M0.md`. Open the pull request on GitHub with the gate table and the report in its description.

## When something fails
| What you see | What to do |
| --- | --- |
| `setup: ...` and a stop | Read the line: it names what is missing or wrong. Fix it and run `bash ci/setup.sh` again; it is safe to repeat. |
| `The SUID sandbox helper binary was found, but is not configured correctly` | Stop and send the message to the agent. Do not turn the sandbox off. |
| No map, or `Graphics` shows Software or none | Stop and tell the agent: the reference machine must draw with its Radeon graphics (M0 plan 4.9). |
| `The probe stopped at: <step>` | Click **Export diagnostics** and give the file to the agent. |
| Probe says `On battery` | Plug in the adapter and run the full probe again. |
| `the reference profile is not committed yet` | Do step 5. |
| `this is not the reference machine: the profile ids differ` | The system or Electron was updated since the profile was recorded. Do steps 4 and 5 again and say so in the pull request. |
| `the packaged application is of commit ...` | Run `pnpm package:e2e`. |
| `probe.derating left out: ...` | Give `--cloud` at least three quick-probe profiles (step 6) and run `bench --ref` again. |
| A row says `FAIL` in the gate table | That is a result, not a mistake in the steps. Do not repeat the run until it passes. Save the files as in step 7 and report the row. If something else was running on the laptop, say so, and repeat the run once. |

## Not covered
Running the laptop as a GitHub Actions runner is not decided (M0 plan, open question 9). Windows has no reference machine: its timings are reported and do not gate.
