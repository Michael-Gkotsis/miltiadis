# M0 demo: what the foundations do

For the owner. About 20 minutes on Windows or Pop!_OS, of which the full hardware probe takes about 8.
M0 shows an empty map, a hardware probe and the checks that guard the code. There is no planning yet.

Parts 1 and 5 need a copy of the source code, set up once as in step 1 of the
[reference-machine runbook](../runbooks/reference-machine.md). That setup is written for Linux, and it
takes extra time. You can also ask the agent to run parts 1 and 5 and show you the output. Parts 2 to 4
need only the installed application.

## Before you start: get the build

Ask the agent in the project for the build. There is no hosted CI: the agent makes it on its own
machine from the commit under review, and passes you one of these:

- Windows: `Miltiadis-Setup-0.0.0-x64.exe` to install, or `Miltiadis-0.0.0-win-x64-portable.zip` to
  unzip anywhere and start with `Miltiadis.exe`.
- Pop!_OS: `Miltiadis-0.0.0-linux-x64.AppImage`, one file that needs no installing.

The Windows build is made on Linux and no check starts it, so your try-out is its first start.

The builds are not signed. Windows may warn you: choose **More info**, then **Run anyway**.

## Part 1: the guard rails (about 4 minutes, development copy)

1. Run every check:
   ```bash
   pnpm check
   ```
   It takes a few minutes and ends with `check: ok`.
2. Break one rule on purpose. The engines may not use `Math.sin`, because its result can differ
   between computers:
   ```bash
   echo 'export const demo = Math.sin(1);' >> packages/sim/src/index.ts
   pnpm exec eslint packages/sim/src/index.ts
   ```
   It fails: `Only the 12 exact Math members are allowed in an engine (SIM-DET-02)`.
   Remove the line again:
   ```bash
   sed -i '$d' packages/sim/src/index.ts
   ```
3. Do the same with a comment that claims speed and names no measurement:
   ```bash
   echo '// PERF: faster' >> packages/sim/src/index.ts
   pnpm exec eslint packages/sim/src/index.ts
   sed -i '$d' packages/sim/src/index.ts
   ```
   It fails: `` `PERF:` needs `Bench: <budget id>` ``.

`git status` should now list no change.

## Part 2: the application without a network (about 3 minutes)

1. **Turn the network off**: unplug the cable and switch Wi-Fi off. Leave it off until part 4 is done.
2. Windows: run the setup file. It installs for your user only and starts the application.
3. Pop!_OS: there is nothing to install. In a terminal, in the folder of the file:
   ```bash
   chmod +x Miltiadis-0.0.0-linux-x64.AppImage
   ./Miltiadis-0.0.0-linux-x64.AppImage
   ```
   On both systems an empty map appears.
4. Drag the map with the mouse and zoom with the wheel. The arrow keys move it, `+` and `-` zoom.
5. With a touch screen: drag with one finger, and zoom with two.

If the application says that the map cannot start, or runs without graphics acceleration, note the
message. If it does not start at all, start it from a terminal and keep what it prints. Do not turn
the sandbox off.

## Part 3: what it knows about your computer (about 10 minutes)

1. Click the version label (`v0.0.0`). **About and diagnostics** opens. `Ctrl+Alt+D` does the same;
   Pop!_OS may take that shortcut for itself.
2. Read the left side:
   - **Version**: the version and the commit the build was made from.
   - **Kernels**: the start of the hash of the compiled kernels, and `self-test pass`.
   - **Fuses**: `4 on · 5 off`. These are Electron's switches, set for each build. Their names are in
     `build-manifest.json`, which part 4 shows.
3. Plug the computer into mains power. Click **Run hardware probe** (not the quick probe). It takes
   about 8 minutes. Do not use the computer meanwhile.
4. When it says `Finished · the profile is in the data folder`, read the right side:

| Row | What it says |
|---|---|
| Cross-origin isolation | `yes`: workers may share memory |
| Shared memory ceiling | how much memory the workers could share |
| Worker scaling | the knee: the number of workers beyond which more add little |
| Ranged reads | how long it takes to read a part of a large file (p95) |
| Graphics and WebGPU | `hardware` is what you want |
| Kernel probe loops | `4 of 4` |
| Sustained run, 3 workers | `5:00 of 5:00`; `skipped: on battery` without mains power |
| Single-worker baseline | rounds each second, one worker, after the long run |

5. Turn the **performance overlay** on, with the switch in the dialog or with `Ctrl+Alt+P`. Close the
   dialog, drag the map and watch the frame times. The overlay also shows the graphics class, the
   WebGPU status and the kernel self-test.

## Part 4: what the application records (about 2 minutes)

1. Open **About and diagnostics** again and click **Export diagnostics**. Save the zip file.
2. Open the zip. Read `README.txt`: it lists every file in it.
3. Open one `app-….jsonl` file in `diagnostics` and read a line or two. Each line is a time, an event
   from a fixed list and a few numbers or codes. There is no file path, no computer name and no
   content of a plan. Hardware names are recorded.
4. Open `build-manifest.json`. It names the nine fuses.

Nothing is sent anywhere. You may turn the network on again.

## Part 5: the restated budgets (about 3 minutes, development copy)

The budgets for your laptop were worked out from its full probe of 23 December 2026. Read
[budgets-restated-M0.md](../performance/budgets-restated-M0.md) together with the agent: the table of
budgets, and the **derating factor**, which says how much slower the laptop is than the cloud machine
that runs the checks.

To work the table out again from today's export, put `hardware-profile.json` from the zip somewhere
outside the repository and run:

```bash
pnpm tools probe:report <path to hardware-profile.json> --out /tmp/miltiadis-report
```

`--out` keeps the committed table as it is. The derating factor needs cloud profiles too
(step 6 of the runbook).

**Your part:** agree the table, or say what must change before M1 and M2 start.

## Afterwards: remove it again (optional)

Windows, setup file: Settings, Apps, Miltiadis, Uninstall. Its folder and both shortcuts go. The zip and
the AppImage: delete the file or folder. Your settings and logs stay in the data folder until you delete it.

## Still open

- The benchmark run on the laptop is not done. You moved it into M1; it is due before M1 closes.
- The builds are not signed, and the Windows installer holds four small parts that state no licence.
  Both are settled before the first release. See [STATUS.md](../progress/STATUS.md).
