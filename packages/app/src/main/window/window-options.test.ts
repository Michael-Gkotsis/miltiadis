import { expect, test } from 'vitest';
import { windowOptions } from './window-options.ts';

test(
  'the window options carry every value of STD-SEC-01 and enable no Blink or experimental feature',
  { tags: ['security'] },
  () => {
    const options = windowOptions();
    const prefs = options.webPreferences ?? {};
    expect.soft(prefs.contextIsolation).toBe(true);
    expect.soft(prefs.sandbox).toBe(true);
    expect.soft(prefs.nodeIntegration).toBe(false);
    expect.soft(prefs.nodeIntegrationInWorker).toBe(false);
    expect.soft(prefs.nodeIntegrationInSubFrames).toBe(false);
    expect.soft(prefs.webSecurity).toBe(true);
    expect.soft(prefs.allowRunningInsecureContent).toBe(false);
    expect.soft(prefs.webviewTag).toBe(false);
    expect.soft(prefs.spellcheck).toBe(false); // the spell checker downloads dictionaries
    expect.soft(prefs.devTools).toBe(false); // off in both build flavours (plan 11.2)
    expect.soft(prefs.experimentalFeatures).toBe(false);
    expect.soft(prefs.v8CacheOptions).toBe('bypassHeatCheck'); // plan 11.1
    expect.soft('enableBlinkFeatures' in prefs).toBe(false);
    expect.soft('preload' in prefs, 'no preload unless the caller names one').toBe(false);
    expect.soft(options.show, 'created hidden, shown when ready').toBe(false);
    expect
      .soft(windowOptions({ preloadPath: '/x/preload.cjs' }).webPreferences?.preload)
      .toBe('/x/preload.cjs');
  },
);
