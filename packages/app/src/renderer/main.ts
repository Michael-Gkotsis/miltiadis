/**
 * Renderer entry of the shell (a placeholder until M00-T16 mounts React and the map).
 *
 * @remarks
 * Owns: the first page the window shows: the application name, so the scheme, the headers and the
 * policy of `app://bundle` can be seen working end to end.
 * Does not own: the React shell, the map and the graphics check (M00-T16), the calls to main (`shared/api/`).
 * Runs in: Electron renderer (sandboxed, no Node).
 */
const root = document.getElementById('root');
if (root !== null) root.textContent = 'Miltiadis';
