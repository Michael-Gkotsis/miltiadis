import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { createProcessRunner, shortened } from './process-runner.ts';

/** An install of stand-in GDAL programs: each is a Node script under a GDAL program's name. */
function install(programs: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'gdal-'));
  onTestFinished(() => {
    rmSync(root, { recursive: true, force: true });
  });
  for (const folder of ['bin', 'share/gdal']) mkdirSync(join(root, folder), { recursive: true });
  for (const [name, body] of Object.entries(programs)) {
    const file = join(root, 'bin', name);
    writeFileSync(file, `#!${process.execPath}\n${body}\n`);
    chmodSync(file, 0o755);
  }
  return root;
}

test(
  'a GDAL program gets its arguments as they are, a small environment and a time limit',
  // Slow: it starts programs and waits for a time limit.
  { tags: ['security', 'slow'] },
  async (context) => {
    context.skip(process.platform === 'win32', 'the stand-in programs need a shebang line');
    const root = install({
      gdalinfo:
        'process.stdout.write(JSON.stringify({ args: process.argv.slice(2), env: process.env }))',
      ogr2ogr: 'process.stderr.write("ERROR 1: no such table"); process.exitCode = 3',
      gdalwarp: 'setTimeout(() => {}, 60_000)',
    });
    const binDir = join(root, 'bin');
    const env = { PATH: '/somewhere', SECRET_TOKEN: 'x', no_proxy: '*', PROJ_DATA: '/proj' };
    const runner = createProcessRunner({ binDir, env, sourceDateEpoch: 1 });

    // No shell reads them: a space, a quote, a substitution and a semicolon stay what they are.
    const args = ['-sql', 'SELECT "a b"; rm -rf $(HOME)', '*'];
    const told = await runner.run('gdalinfo', args);
    const seen = JSON.parse(told.ok ? told.value.stdout : '{}') as {
      args: string[];
      env: Record<string, string>;
    };
    expect(seen.args).toEqual(args);
    // Longer ones than Windows takes come in a file, quoted as GDAL reads it.
    const many = ['-q', 'C:\\new maps\\a "b".tif', ...Array<string>(3000).fill('/sheet.tif')];
    const short = shortened(many, () => root);
    expect(short).toEqual(['--optfile', join(root, 'arguments.txt')]);
    const list = readFileSync(short[1] ?? '', 'utf8');
    expect(list.split('\n').slice(0, 2)).toEqual(['"-q"', '"C:\\\\new maps\\\\a \\"b\\".tif"']);
    expect(seen.env).toEqual({
      PATH: binDir,
      // The data beside the programs, and the variable of the parent where there is none.
      GDAL_DATA: join(root, 'share', 'gdal'),
      PROJ_DATA: '/proj',
      SOURCE_DATE_EPOCH: '1',
      LC_ALL: 'C',
      TZ: 'UTC',
      GDAL_NUM_THREADS: '1',
      GDAL_PAM_ENABLED: 'NO',
      PROJ_NETWORK: 'OFF',
      GDAL_HTTP_PROXY: 'http://127.0.0.1:0',
      GDAL_HTTPS_PROXY: 'http://127.0.0.1:0',
      GDAL_CONFIG_FILE: '',
      GDAL_VRT_ENABLE_PYTHON: 'NO',
    });
    // The GDAL that ships is known by the data in its own folder: no plugins, no formats nobody has.
    mkdirSync(join(binDir, 'data'));
    const shipped = await createProcessRunner({ binDir, env }).run('gdalinfo', [], ['ECRGTOC']);
    const own = JSON.parse(shipped.ok ? shipped.value.stdout : '{}') as { env: object };
    // Its PROJ has its data inside, so another install's folder is not passed on.
    expect(own.env).not.toHaveProperty('PROJ_DATA');
    expect(own).toMatchObject({
      env: {
        GDAL_DATA: join(binDir, 'data'),
        GDAL_DRIVER_PATH: 'disable',
        GDAL_SKIP: expect.stringMatching(/GenBin.*,ECRGTOC$/) as string,
      },
    });

    const failed = await runner.run('ogr2ogr', []);
    expect(!failed.ok && [failed.error.code, failed.error.message]).toEqual([
      'pack.gdal-failed',
      expect.stringContaining('no such table'),
    ]);
    const full = createProcessRunner({ binDir, env, isDiskFull: () => true });
    const unwritten = await full.run('ogr2ogr', []);
    expect(!unwritten.ok && unwritten.error.code).toBe('pack.no-space');
    const stuck = await createProcessRunner({ binDir, env, timeoutMs: 200 }).run('gdalwarp', []);
    expect(!stuck.ok && stuck.error.code).toBe('pack.gdal-timeout');
    const absent = await runner.run('ogrinfo', []);
    expect(!absent.ok && absent.error.code).toBe('pack.gdal-missing');
  },
);
