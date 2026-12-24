---
status: accepted
date: 2026-12-24
decision-makers: Michael Gkotsis (owner)
source: the owner's request of 24 December 2026; M0 plan question 8, M14 plan question 2 (no DR or PA id)
---
# Give Linux a Debian package beside the AppImage, built with dpkg-deb

## Context and Problem Statement
The owner asked for a `.deb` for Linux too. The AppImage starts without Chromium's sandbox where the system forbids unprivileged user namespaces (Ubuntu 24.04). How is the package built, and how does it keep the sandbox?

## Considered Options
- electron-builder's deb target, which downloads `fpm` and adds scripts that run as root.
- `dpkg-deb` of the build machine, on the release folder that is already checked.

## Decision Outcome
The owner decided on the package. The building session chose how it is built:

- `pnpm package --installer` on Linux also writes `miltiadis-amd64-<version>.deb`, with `dpkg-deb` (`packages/tools/src/release/deb.ts`).
- It holds files only and no maintainer script. The application lies in `/opt/Miltiadis`, with a link in `/usr/bin` and a menu entry.
- `chrome-sandbox` is setuid root (mode 4755), as Chromium documents.
- Debian's version carries the time and the commit of the build, so a later build replaces an earlier one of the same application version.

### Consequences
- Good, because no new tool is downloaded and nothing of ours runs as root during installation.
- Good, because the sandbox stays on where user namespaces are forbidden.
- Bad, because the package puts one setuid root program on the system: Chromium's own, unchanged.
- Bad, because the list of needed libraries is kept by hand, beside `ci/apt-packages.txt`.

### Confirmation
Each build reads the package back: the fuses, the archive, the notices and the mode of `chrome-sandbox`. Installation, start as an ordinary user with and without user namespaces, update and removal were tried on Ubuntu 22.04 in a container on 24 December 2026.
