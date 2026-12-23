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

### 4. Tools downloaded outside npm (Node, Rust and others)

- Node (`.node-version`, and the second one of `ci/second-node-version`, on which CI repeats the known answers):
  `ci/node-checksums.txt` must equal `https://nodejs.org/dist/v<version>/SHASUMS256.txt`
  (the online check compares them). By hand, once per Node version, verify the signature of that file:

  ```bash
  curl -O https://nodejs.org/dist/v24.24.0/SHASUMS256.txt -O https://nodejs.org/dist/v24.24.0/SHASUMS256.txt.asc
  gpg --verify SHASUMS256.txt.asc            # note the key id of the signer
  # get the key of that id from https://github.com/nodejs/release-keys (keys/<fingerprint>.asc),
  # check that its fingerprint is in that repository's keys.list and in nodejs/node README.md
  gpg --import <fingerprint>.asc && gpg --verify SHASUMS256.txt.asc   # "Good signature"
  ```

- Rust toolchain (from M00-T10): `rust-toolchain.toml` pins the channel. Once per Rust version, verify the
  channel manifest's signature: download `https://static.rust-lang.org/dist/channel-rust-<version>.toml`
  and its `.asc`, import the Rust release key from `https://static.rust-lang.org/rust-key.gpg.ascii`,
  check that its fingerprint is `108F 6620 5EAE B0AA A8DD 5E1C 85AB 96E6 FA1B E5FE` (the one rust-lang.org
  publishes), and run `gpg --verify`. rustup checks every component against the SHA-256 in that
  manifest when it installs. rustup itself (Linux CI) is pinned in `ci/rustup-checksums.txt`, copied from
  `https://static.rust-lang.org/rustup/archive/<version>/<target>/rustup-init.sha256`; `ci/setup.sh`
  checks the download against it and installs with `--no-self-update`. Crates: section 5.
- Anything else a task downloads: record the official source, the version, the checksum or signature
  that was checked, and where the check is repeated.

### 5. Crates (Cargo)

Every crate, direct and transitive, comes from `vendor/cargo/` (the committed output of `cargo vendor`);
`.cargo/config.toml` replaces crates.io with that folder and every cargo command runs with
`--locked --offline`. Shipped kernel crates have no third-party dependency at all
(`crates/kernels-check/tests/workspace.rs` asserts it); third-party crates are dev-dependencies of
`kernels-check` only. A crate change is an owner decision. Before the commit that adds or updates one:

1. Pin exactly. In `[workspace.dependencies]` of `Cargo.toml` write `version = "=x.y.z"` and turn default
   features off unless one is needed; each crate's `Cargo.toml` takes it with `workspace = true`. Run
   `cargo update -p <name> --precise <version>` (network on), then `cargo vendor --locked vendor/cargo`.
2. Release age. For every crate that is new or changed in `Cargo.lock`, read `created_at` of the locked
   version from `https://crates.io/api/v1/crates/<name>/<version>` (send a generic `User-Agent`). It must
   be at least 7 days old on the day of the task, as for npm. Check that no newer release of the same
   line is a security fix you would skip.
3. Advisories. Clone the RustSec database (`git clone --depth 1 https://github.com/rustsec/advisory-db`),
   read every `crates/<name>/RUSTSEC-*.md` of each locked crate and compare its `[versions]` with the
   locked version. Record the database commit you read. `bash ci/cargo-tools.sh advisories` (network on)
   runs `cargo deny check advisories` for the workspace and the tools' lockfiles; it is the weekly job, and
   S-18 (M00-T26) adds a vendored copy for offline runs.
4. Yanked. In the sparse index (`https://index.crates.io/<prefix>/<name>`, one JSON line per version), the
   locked version must have `"yanked": false`.
5. Checksums. The `checksum` of each `Cargo.lock` entry must equal the index's `cksum` for that version.
   After `cargo vendor`, every file in `vendor/cargo/<crate>/` must match its
   `.cargo-checksum.json`; cargo refuses a mismatch at build time, and a fresh clone (`git clone`, then
   `cargo test --locked --offline`) proves the committed bytes survive git's line-ending rules.
6. Code that runs at build time. List `build.rs` files (`build =` in each vendored `Cargo.toml`) and
   `proc-macro = true` crates, and read each one: it may read environment variables and probe the
   compiler, but must not open a network connection, write outside `OUT_DIR`, or run a downloaded binary.
   A crate that ships prebuilt binaries or object files is refused.
7. Names and owners. Read every name in `Cargo.lock` for typosquats (a letter off, `-` against `_`, a
   popular name with a suffix) and explain each transitive crate (`cargo tree -e normal,dev -i <name>`).
   Check the publisher (`published_by` in the API answer) and owners
   (`https://crates.io/api/v1/crates/<name>/owners`) against the repository you expect.
8. Incidents. Search for `<crate> crates.io compromised` and the RustSec and crates.io blogs for the
   last months; malicious crates are usually removed from crates.io, so a crate that is gone or a version
   that was deleted is itself a stop.

Licences of the vendored crates must be on the STD-DEP-04 list (plus Zlib, shared decisions 2.10);
`cargo deny check licenses` enforces it from `deny.toml` in `pnpm check`. cargo-about feeds the licence
report of M00-T27.

**Cargo tools: cargo-deny 0.22.3 and cargo-about 0.9.3** (admitted 11 Dec 2026, M00-T10). They are not
installed with `cargo install --locked`, because the lockfiles published with them carry crates with
advisories. Each has a build manifest and a committed `Cargo.lock` in `ci/tools/<tool>/`: the published
lockfile with only the fix releases changed. `ci/cargo-tools.sh` copies the folder outside the
repository (the vendored-source replacement of `.cargo/config.toml` would refuse crates that are not in
`vendor/cargo`), builds with `cargo build --release --locked` on the pinned toolchain, and keeps the
binaries under a key of the `ci/tools` files and the toolchain; CI caches them under the same key. The
crates of these lockfiles are checked with steps 2 to 8 above like ours. They are built and run on Linux
only: `ring`, which both tools need, ships prebuilt object files that it links on Windows only, and the
`windows_*` crates ship import libraries that are linked on Windows only; on Linux every object is
compiled from source, so the rule of step 6 holds. To update a tool: change its pin, copy the new
published `Cargo.lock`, change only what an advisory or a yank forces, and repeat the checks.

**Exception, 11 Dec 2026 (owner, Michael: "we can for now take their safe versions no matter the 7 day
rule to avoid blocking m0 and then 7 day recheck them").** The fix releases in the tools' lockfiles are
admitted although younger than 7 days: `serde_json` 1.0.157 (published 7 Dec 2026) and `serde`,
`serde_core`, `serde_derive` 1.0.230 (8 Dec 2026). The exception covers only these four; every other
crate of both lockfiles is at least 7 days old, and every other check of this section was made
(docs/security/audit-2026-12-11.md, addendum "M00-T10 follow-up"). **Recheck on 15 Dec 2026**, when all
four are 7 days old: repeat steps 2 to 8 for them (yanked, advisories, owners, incident search) and
record the result in that addendum.

**Exception, 22 Dec 2026 (owner, Michael, decision card).** `electron` 45.8.2 is admitted four days after its
release (18 Dec 2026), because it carries the Chromium security fixes of December and Node 24.24.0. The
exception covers this one version: `minimumReleaseAgeExclude` in `pnpm-workspace.yaml` and
`releaseAgeExceptions` in `ci/supply-chain.json` name it exactly, the offline check fails when the two lists
differ or an entry is not an exact version, and every other check of section 1 was made (addendum "Node 24.24.0,
Electron 45.8.2 and @types/node"). **Recheck on 25 Dec 2026** and remove both entries.

**Exception, 23 Dec 2026 (owner, Michael, in the project chat).** Node 26.15.1, on which CI repeats the known
answers (`ci/second-node-version`), is admitted five days after its release (17 Dec 2026): 26.15.0 has a critical
flaw that it fixes. The other checks of section 4 were made (addendum "Node 26.15.1 as the second Node").
**Recheck on 25 Dec 2026.**

## The pnpm settings that enforce it

All in `pnpm-workspace.yaml` (the offline check fails when one is missing or weakened):

| Setting                                     | Effect                                                                                      |
| ------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `minimumReleaseAge: 10080`                  | pnpm refuses a version younger than 7 days, even when a range or `latest` would pick it     |
| `minimumReleaseAgeExclude`                  | only the exact versions the owner admitted early (`releaseAgeExceptions` in `ci/supply-chain.json`, checked to be the same list); absent otherwise |
| `blockExoticSubdeps: true`                  | a transitive dependency from git or a tarball URL is refused                                |
| `strictDepBuilds: true` and `allowBuilds`   | an install script of a package not listed in `allowBuilds` fails the install                |
| `trustPolicy: no-downgrade`                 | a version with weaker provenance than an earlier one is refused                             |
| `savePrefix: ''` and exact catalog versions | no range can pull a newer, unchecked version; the lockfile is installed with `--frozen-lockfile` |

`ci/setup.sh` installs pnpm itself with `--ignore-scripts` on Linux. On Windows it runs the install script
of `pnpm@12.28.0` (it links the native binary); that package is listed in `reviewedInstallScripts`.

## Where it runs

- `pnpm check` runs the offline part (lockfile source and integrity, incident list, pnpm settings): no
  network, well under a second. Its cargo steps run with `--locked --offline`, so a crate that is not in
  `Cargo.lock` and `vendor/cargo/` with matching checksums cannot build, and on Linux
  `cargo deny --frozen check bans licenses sources` applies `deny.toml`.
- `pnpm tools supply-chain --online --list` is the admission check of the task that changes dependencies,
  actions, the image or Node. It prints one line and exits 0 when the network is unreachable
  (`--require-online` makes that a failure).
- The weekly workflow runs it with `--require-online` as the networked, non-blocking advisory job, so an
  advisory published after admission shows up within a week. Its `cargo-advisories` job does the same for
  crates: `bash ci/cargo-tools.sh advisories` (RustSec and yanked versions, for the workspace and for the
  lockfiles of cargo-deny and cargo-about). Add a pull-request run of it when the owner
  wants the check to block a merge.

## Incident list

Kept in `ci/supply-chain.json` (machine-checked) with the source of each entry. Checked on 11 and 22 Dec 2026
(the second search added no entry: docs/security/audit-2026-12-11.md, addendum of 22 Dec).
Nothing below names a package, crate, version or action that this repository uses. No incident of November or
December 2026 involving npm, GitHub Actions, Docker Hub or nodejs.org came up in the searches made on 11 Dec; a December 2026 headline about a HashiCorp CI breach was seen without detail and is not on the list.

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
| 20 Aug 2026 | crates.io: `arrayref` 0.3.10, `internment` 0.8.7, `append-only-vec` 0.1.9 republished to depend on `proc-macro1`, whose build script downloaded a payload; `proc-macro1`, `proc-macro-en`, `aovine`, `arone`, `aronenao`, `tinymember` malicious; all deleted | no (crates; checked by hand, section 5) | [Rust blog](https://blog.rust-lang.org/2026/08/20/supply-chain-attack-on-arrayref/) |
| 5 Oct 2026 | `@subql/common` 5.8.3 (publish workflow modified) | version | [AgentBeam tracker](https://agentbeam.com/blog/october-2026-software-supply-chain-incidents-tracker) |

The pnpm line itself is clean: the advisories found (path traversal in the global virtual store, CVE-2026-145650)
affect 12.0.0 to 12.9.x and are fixed in 12.10.0; the pin is 12.28.0 (22 Dec 2026). Sources for the tools:
[Safeguard](https://safeguard.sh/resources/blog/pnpm-cve-2026-145650-path-traversal-global-virtual-store),
[OX Security](https://www.ox.security/ox-radar/npm/pnpm/). The weekly job reads the registry's advisory
database, which is the authority for later findings.

Method note: the incident pages were read through a summarising fetch tool, some from stored copies, so
versions were taken only where a page listed them. Where a page gave no versions (Shai-Hulud 1 and 2, Nx,
the TanStack and AntV waves) the list holds scopes or nothing, and the registry advisory check plus the
release age carry the defence. When a new incident is reported, add it to `ci/supply-chain.json` with its
source, in the pull request of the task that learned of it.
