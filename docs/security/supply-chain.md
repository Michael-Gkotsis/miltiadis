# Supply chain: what to check before admitting anything

The owner's standing rule (11 Dec 2026): before using any package or dependency, make sure it is not
compromised, infected or insecure. It covers every npm package (direct and transitive), GitHub Action,
container image, crate and tool, including each one a task pins.

AGENTS.md still applies: a new dependency, a lockfile change or a change to a gate is an owner decision.
This procedure is what a task does first, so the owner decides with the facts in front of them.

## Procedure

Run it in the task that adds or updates the thing, before the commit. Write the result into the task's
evidence (the command, the date, the findings).

### 1. Every npm package, direct and transitive

1. Pick the newest version that is at least 7 days old. `minimumReleaseAge` (below) enforces it at
   install; the check below proves it.
2. Run `pnpm install`, then `pnpm tools supply-chain --online --list`. It exits non-zero on any failure:
   - an advisory for the locked version in the registry's advisory database (the endpoint under
     `pnpm audit`);
   - a package or version on the incident list (`ci/supply-chain.json`), or a package of a compromised scope;
   - a registry signature that does not verify against the registry's published keys, or a lockfile
     integrity that differs from the registry's;
   - provenance lost: an earlier version has a SLSA attestation and this one has none;
   - an install script (`preinstall`, `install`, `postinstall`) or a `binding.gyp` in a package that
     `allowBuilds` does not allow and nobody reviewed (`reviewedInstallScripts` in `ci/supply-chain.json`);
   - a release younger than `minimumReleaseAge`.
3. Read the notes it prints and judge them: a changed publisher, a version without provenance, a
   deprecated version. A note is not a failure, but an unexplained one is a stop: report it to the owner.
4. By hand, for each package that is new to the lockfile (the command cannot judge these):
   - Is the name what it should be (a typosquat of a popular name, a name that sounds like the real one)?
     Is it a transitive package you cannot explain? Find who depends on it in `pnpm-lock.yaml`.
   - Does `npm view <name> maintainers repository time.created` show the maintainers and repository you
     expect, and a history that fits? Is a very new package or a recent change of maintainer explained?
   - Search the incident sources below for the package name. A "clean latest" tag proves nothing.
5. Never run a package's code to check it. No `npx`, no `pnpm dlx`, no install on a machine that holds
   secrets before the checks pass. Downloaded files are data.

Limits, so nobody over-trusts a green run: provenance and a valid signature prove where a tarball was
built, not that it is harmless (the TanStack worm of May 2026 published malicious versions with valid
provenance). `--ignore-scripts` does not stop a malicious `binding.gyp` (Phantom Gyp, June 2026); the
command flags `binding.gyp` for that reason. The 7-day release age is the strongest single defence:
nearly every incident below was found and withdrawn within hours to a few days.

### 2. GitHub Actions

1. Pin by the full 40-character commit hash with `# vX.Y.Z` after it. `pnpm tools workflow-lint` enforces it.
2. The hash must be the commit the official tag points at. `pnpm tools supply-chain --online` runs
   `git ls-remote https://github.com/<owner>/<repo>.git refs/tags/<tag>` (and the peeled `^{}` form) and
   fails when it differs. For a new action, also check by hand: the commit is on the default branch
   (`git clone --bare --filter=blob:none`, then `git branch --contains <sha>`), it is not from a fork,
   its date fits the release, and the repository's security advisories and the incident list are clear.
3. Prefer actions of `actions/*`. Anything else needs the owner's yes. An action on the incident list
   (`ci/supply-chain.json`, `actions`) fails the offline check.
4. A workflow never uses `pull_request_target` with fork code, and a pull request reads no secret
   (`workflow-lint`). Never let a release or cache step run from a pull request's code: the TanStack worm
   used exactly that chain (pull request, cache poisoning, token theft).

### 3. Container image

Pin by digest in `ci/images.json`, taken from the official Docker Hub library repository.
`GET https://hub.docker.com/v2/repositories/library/<name>/tags/<tag>` returns the `digest` of the
multi-architecture index; it must equal the pinned digest on the day you pin it. The online check prints a
note when the tag has moved on (it is rebuilt every few weeks); updating the digest is its own pull request.

### 4. Tools downloaded outside npm (Node, later Rust and others)

- Node: `ci/node-checksums.txt` must equal `https://nodejs.org/dist/v<version>/SHASUMS256.txt`
  (the online check compares them). By hand, once per Node version, verify the signature of that file:

  ```bash
  curl -O https://nodejs.org/dist/v24.23.0/SHASUMS256.txt -O https://nodejs.org/dist/v24.23.0/SHASUMS256.txt.asc
  gpg --verify SHASUMS256.txt.asc            # note the key id of the signer
  # get the key of that id from https://github.com/nodejs/release-keys (keys/<fingerprint>.asc),
  # check that its fingerprint is in that repository's keys.list and in nodejs/node README.md
  gpg --import <fingerprint>.asc && gpg --verify SHASUMS256.txt.asc   # "Good signature"
  ```

- Crates (from M00-T10): `cargo vendor` with `Cargo.lock`, `cargo deny` with a vendored advisory database
  (shared decisions S-18), `deny.toml` source restrictions. The same questions as for npm apply by hand:
  name, owner (`cargo owner --list` or crates.io), age of the release, build scripts (`build.rs`) and
  proc-macros, which run at build time. The networked advisory job of the weekly workflow checks the
  database against the lockfile.
- Anything else a task downloads: record the official source, the version, the checksum or signature
  that was checked, and where the check is repeated.

## The pnpm settings that enforce it

All in `pnpm-workspace.yaml` (the offline check fails when one is missing or weakened):

| Setting                                     | Effect                                                                                      |
| ------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `minimumReleaseAge: 10080`, no exclusions   | pnpm refuses a version younger than 7 days, even when a range or `latest` would pick it     |
| `blockExoticSubdeps: true`                  | a transitive dependency from git or a tarball URL is refused                                |
| `strictDepBuilds: true` and `allowBuilds`   | an install script of a package not listed in `allowBuilds` fails the install                |
| `trustPolicy: no-downgrade`                 | a version with weaker provenance than an earlier one is refused                             |
| `savePrefix: ''` and exact catalog versions | no range can pull a newer, unchecked version; the lockfile is installed with `--frozen-lockfile` |

`ci/setup.sh` installs pnpm itself with `--ignore-scripts` on Linux. On Windows it runs the install script
of `pnpm@12.26.0` (it links the native binary); that package is listed in `reviewedInstallScripts`.

## Where it runs

- `pnpm check` runs the offline part (lockfile source and integrity, incident list, pnpm settings): no
  network, well under a second.
- `pnpm tools supply-chain --online --list` is the admission check of the task that changes dependencies,
  actions, the image or Node. It prints one line and exits 0 when the network is unreachable
  (`--require-online` makes that a failure).
- The weekly workflow runs it with `--require-online` as the networked, non-blocking advisory job, so an
  advisory published after admission shows up within a week. Add a pull-request run of it when the owner
  wants the check to block a merge.

## Incident list

Kept in `ci/supply-chain.json` (machine-checked) with the source of each entry. Checked on 11 Dec 2026.
Nothing below names a package, version or action that this repository uses. No incident of November or
December 2026 involving npm, GitHub Actions, Docker Hub or nodejs.org came up in the searches made on that
date; a December 2026 headline about a HashiCorp CI breach was seen without detail and is not on the list.

| Date | Incident | In the machine list | Source |
| --- | --- | --- | --- |
| Mar 2025 | `tj-actions/changed-files` (CVE-2025-30066): tags moved to a commit that dumps secrets | action | [CISA](https://www.cisa.gov/news-events/alerts/2025/03/18/supply-chain-compromise-third-party-github-action-cve-2025-30066) |
| Jul 2025 | `eslint-config-prettier`, `eslint-plugin-prettier`, `synckit`, `@pkgr/core`, `napi-postinstall`: maintainers phished through a fake npm domain | versions | [cybersecuritynews](https://cybersecuritynews.com/threat-actors-hijack-popular-npm-packages/) |
| Aug 2025 | Nx "s1ngularity": malicious `nx` releases stole secrets with AI command-line tools | no (versions not read) | [nx postmortem](https://nx.dev/blog/s1ngularity-postmortem), [Socket](https://socket.dev/blog/nx-packages-compromised) |
| 8 Sep 2025 | `chalk`, `debug`, `ansi-styles`, `ansi-regex`, `strip-ansi`, `wrap-ansi`, `error-ex`, `is-arrayish` and 12 more (maintainer phished) | versions | [Semgrep](https://semgrep.dev/blog/2025/chalk-debug-and-color-on-npm-compromised-in-new-supply-chain-attack), [Sonatype](https://www.sonatype.com/blog/npm-chalk-and-debug-packages-hit-in-software-supply-chain-attack) |
| Sep 2025 | Shai-Hulud, the first self-replicating npm worm | no (hundreds of packages) | [Unit 42](https://unit42.paloaltonetworks.com/monitoring-npm-supply-chain-attacks/) |
| Nov 2025 | Shai-Hulud 2.0: preinstall worm, 25,000 repositories published secrets | no | [The Register](https://www.theregister.com/2025/11/24/shai_hulud_npm_worm/) |
| 19 Mar 2026 | `aquasecurity/trivy-action` (75 of 76 tags), `setup-trivy`, Trivy 0.69.4 | actions | [Snyk](https://snyk.io/articles/trivy-github-actions-supply-chain-compromise/) |
| 31 Mar 2026 | `axios` 1.14.1 and 0.30.4 with injected `plain-crypto-js` (maintainer's credentials) | versions | [Malwarebytes](https://www.malwarebytes.com/blog/news/2026/03/axios-supply-chain-attack-chops-away-at-npm-trust) |
| 22 Apr 2026 | `@bitwarden/cli` 2026.4.0 (preinstall, poisoned CI step) | no | [Phoenix Security](https://phoenix.security/accelerating-supply-chain-attacks-npm-pypi-vsx-ai-enabled-2026/) |
| 11 May 2026 | TanStack worm: pull-request workflow, cache poisoning, OIDC token theft; valid provenance on malicious versions; 169 packages | scopes | [Orca](https://orca.security/resources/blog/tanstack-npm-supply-chain-worm/) |
| 18 May 2026 | `actions-cool/issues-helper`: every tag re-pointed to a credential stealer | action | [sean.dev](https://sean.dev/2026/05/actions-cool/issues-helper-compromised/) |
| 19 May 2026 | `@antv` wave, 323 packages from one maintainer account | scope | [Unit 42](https://unit42.paloaltonetworks.com/monitoring-npm-supply-chain-attacks/) |
| 1 to 3 Jun 2026 | Miasma: `@redhat-cloud-services`; "Phantom Gyp" (`binding.gyp` runs code without any script) | scopes, versions | [Snyk](https://snyk.io/blog/node-gyp-supply-chain-compromise-self-propagating-npm-worm-binding-gyp/) |
| 14 Jul 2026 | AsyncAPI (unprotected branches in CI) | no | [Unit 42](https://unit42.paloaltonetworks.com/monitoring-npm-supply-chain-attacks/) |
| 4 to 6 Aug 2026 | ChainDrop: `keyv`, `flat-cache`, `file-entry-cache`, `cacheable*`, `cache-manager` and about 1,300 versions | versions, scope | [Microsoft](https://www.microsoft.com/en-us/security/blog/2026/08/04/chaindrop-supply-chain-compromise-anatomy-self-propagating-worm/), [CSA Singapore](https://www.csa.gov.sg/alerts-and-advisories/advisories/ad-2026-009/) |
| 5 Oct 2026 | `@subql/common` 5.8.3 (publish workflow modified) | version | [AgentBeam tracker](https://agentbeam.com/blog/october-2026-software-supply-chain-incidents-tracker) |

The pnpm line itself is clean: the advisories found (path traversal in the global virtual store, CVE-2026-145650)
affect 12.0.0 to 12.9.x and are fixed in 12.10.0; the pin is 12.26.0. Sources for the tools:
[Safeguard](https://safeguard.sh/resources/blog/pnpm-cve-2026-145650-path-traversal-global-virtual-store),
[OX Security](https://www.ox.security/ox-radar/npm/pnpm/). The weekly job reads the registry's advisory
database, which is the authority for later findings.

Method note: the incident pages were read through a summarising fetch tool, some from stored copies, so
versions were taken only where a page listed them. Where a page gave no versions (Shai-Hulud 1 and 2, Nx,
the TanStack and AntV waves) the list holds scopes or nothing, and the registry advisory check plus the
release age carry the defence. When a new incident is reported, add it to `ci/supply-chain.json` with its
source, in the pull request of the task that learned of it.
