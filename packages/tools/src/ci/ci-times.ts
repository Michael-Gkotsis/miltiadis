/**
 * `pnpm tools ci-times [--runs 10]`: p50 and p95 wall time per tier and per job of the last CI runs.
 *
 * @remarks
 * Owns: reading completed runs of one workflow and one branch from the GitHub REST API, and the
 * percentile arithmetic and table. Exit item 12 of M0 reads the pull-request tier with it.
 * Does not own: the workflows, or any decision about a budget (it prints the verdict, the owner decides).
 * Runs in: Node 24 and 26 only.
 *
 * It uses `gh api` when the GitHub CLI is installed and answers, and plain `fetch` otherwise, with
 * `GH_TOKEN` or `GITHUB_TOKEN` as a bearer token when one is set. The repository is public, so
 * no token is needed (60 requests an hour without one; a run of ten uses 11).
 *
 * @see docs/plans/M00-foundations.md section 11.6
 *
 * @packageDocumentation
 */
import { spawnSync } from 'node:child_process';

/** What the command needs from the GitHub REST API, as a function from a path to parsed JSON. */
export type Fetcher = (path: string) => Promise<unknown>;

/** Options of one report. */
export interface Options {
  readonly repo: string;
  readonly branch: string;
  readonly workflow: string;
  readonly runs: number;
  readonly budgetSeconds: number;
}

interface RunSample {
  readonly id: number;
  readonly tierSeconds: number;
  readonly jobs: ReadonlyMap<string, number>;
}

/** Nearest-rank percentile of `values` (any order); `p` in 0..100. Empty input gives NaN. */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[Math.min(rank, sorted.length) - 1] ?? Number.NaN;
}

function seconds(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / 1000;
}

interface RunInfo {
  readonly id: number;
  readonly conclusion: string | null;
  readonly run_started_at: string;
}
interface JobInfo {
  readonly name: string;
  readonly conclusion: string | null;
  readonly started_at: string | null;
  readonly completed_at: string | null;
}

/** Collects the newest `runs` successful runs and their per-job durations. */
export async function collect(
  fetcher: Fetcher,
  options: Options,
): Promise<{ samples: RunSample[]; completed: number }> {
  const query = new URLSearchParams({
    branch: options.branch,
    status: 'completed',
    per_page: '100',
  });
  const listing = (await fetcher(
    `repos/${options.repo}/actions/workflows/${options.workflow}/runs?${query.toString()}`,
  )) as { workflow_runs?: RunInfo[] };
  const completed = listing.workflow_runs ?? [];
  const good = completed.filter((run) => run.conclusion === 'success').slice(0, options.runs);
  const samples: RunSample[] = [];
  for (const run of good) {
    const jobsPage = (await fetcher(
      `repos/${options.repo}/actions/runs/${String(run.id)}/jobs?per_page=100&filter=latest`,
    )) as { jobs?: JobInfo[] };
    const jobs = new Map<string, number>();
    let end = Date.parse(run.run_started_at);
    for (const job of jobsPage.jobs ?? []) {
      if (job.conclusion !== 'success' || job.started_at === null || job.completed_at === null)
        continue;
      jobs.set(job.name, seconds(job.started_at, job.completed_at));
      end = Math.max(end, Date.parse(job.completed_at));
    }
    samples.push({
      id: run.id,
      tierSeconds: (end - Date.parse(run.run_started_at)) / 1000,
      jobs,
    });
  }
  return { samples, completed: completed.length };
}

/** Renders the table and the verdict line. */
export function render(
  samples: readonly RunSample[],
  completed: number,
  options: Options,
): string[] {
  const lines: string[] = [];
  lines.push(
    `ci-times: ${options.repo}, ${options.workflow} on ${options.branch}: ${String(samples.length)} successful run(s) used, ${String(completed)} completed run(s) listed`,
  );
  if (samples.length === 0) {
    lines.push('ci-times: no successful run to read yet');
    return lines;
  }
  const names = [...new Set(samples.flatMap((s) => [...s.jobs.keys()]))].sort();
  const rows: [string, number[]][] = [
    ['tier (run start to last job end)', samples.map((s) => s.tierSeconds)],
    ...names.map((name): [string, number[]] => [
      name,
      samples.flatMap((s) => (s.jobs.has(name) ? [s.jobs.get(name) ?? 0] : [])),
    ]),
  ];
  const width = Math.max(...rows.map(([name]) => name.length));
  lines.push(
    `${'name'.padEnd(width)}  ${'p50 s'.padStart(7)} ${'p95 s'.padStart(7)} ${'max s'.padStart(7)} ${'n'.padStart(3)}`,
  );
  for (const [name, values] of rows) {
    const cell = (n: number): string => String(Math.round(n)).padStart(7);
    lines.push(
      `${name.padEnd(width)}  ${cell(percentile(values, 50))} ${cell(percentile(values, 95))} ${cell(Math.max(...values))} ${String(values.length).padStart(3)}`,
    );
  }
  const p50 = percentile(rows[0]?.[1] ?? [], 50);
  const within = p50 <= options.budgetSeconds;
  lines.push(
    `ci-times: tier p50 ${String(Math.round(p50))} s against a budget of ${String(options.budgetSeconds)} s: ${within ? 'within' : 'OVER'} (${String(samples.length)} run(s); the exit item asks for 10)`,
  );
  return lines;
}

/**
 * A fetcher over `gh api`. When `gh` is missing, or says it cannot authenticate, it falls back to
 * `fetch`: with `GH_TOKEN` or `GITHUB_TOKEN` as a bearer token when one is set, and once more
 * without it when GitHub refuses the token (the repository is public). Any other `gh` failure
 * (a 404 for a workflow that does not exist, say) is the answer and is thrown as it is.
 */
export function defaultFetcher(): Fetcher {
  return async (path) => {
    const gh = spawnSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (gh.status === 0 && gh.error === undefined) return JSON.parse(gh.stdout) as unknown;
    const needsFallback = gh.error !== undefined || /auth|token|login|credential/i.test(gh.stderr);
    if (!needsFallback) throw new Error(`gh api ${path} failed: ${gh.stderr.trim()}`);

    const token = process.env['GH_TOKEN'] ?? process.env['GITHUB_TOKEN'] ?? '';
    const get = async (bearer: string): Promise<{ ok: boolean; status: number; body: string }> => {
      const headers: Record<string, string> = {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      };
      if (bearer !== '') headers['Authorization'] = `Bearer ${bearer}`;
      const response = await fetch(`https://api.github.com/${path}`, { headers });
      return { ok: response.ok, status: response.status, body: await response.text() };
    };
    let answer = await get(token);
    if (answer.status === 401 && token !== '') answer = await get('');
    if (!answer.ok) {
      throw new Error(
        `GitHub API ${String(answer.status)} for ${path}: ${answer.body.slice(0, 200)}`,
      );
    }
    return JSON.parse(answer.body) as unknown;
  };
}

/** Parses the arguments after `ci-times`. */
export function parseArgs(
  args: readonly string[],
  defaults: { repo: string; branch: string; budgetSeconds: number },
): Options {
  const options = {
    repo: defaults.repo,
    branch: defaults.branch,
    workflow: 'pr.yml',
    runs: 10,
    budgetSeconds: defaults.budgetSeconds,
  };
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i];
    const value = args[i + 1];
    if (value === undefined) throw new Error(`ci-times: ${flag ?? ''} needs a value`);
    if (flag === '--runs') options.runs = Number(value);
    else if (flag === '--branch') options.branch = value;
    else if (flag === '--workflow') options.workflow = value;
    else if (flag === '--repo') options.repo = value;
    else if (flag === '--budget') options.budgetSeconds = Number(value);
    else
      throw new Error(
        `ci-times: unknown option ${flag ?? ''}; use --runs, --branch, --workflow, --repo, --budget`,
      );
  }
  if (!Number.isInteger(options.runs) || options.runs < 1)
    throw new Error('ci-times: --runs must be a positive whole number');
  if (!(options.budgetSeconds > 0))
    throw new Error('ci-times: --budget must be a positive number of seconds');
  return options;
}

/** Works out the repository and branch from the environment and git when the flags do not say. */
export function detectDefaults(): { repo: string; branch: string } {
  let repo = process.env['GITHUB_REPOSITORY'] ?? '';
  if (repo === '') {
    const url = spawnSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' });
    const match = /github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\s*$/.exec(url.stdout);
    repo = match?.[1] ?? '';
  }
  if (repo === '') throw new Error('ci-times: cannot tell the repository; pass --repo owner/name');
  const head = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' });
  const branch = head.status === 0 && head.stdout.trim() !== 'HEAD' ? head.stdout.trim() : 'main';
  return { repo, branch };
}
