// @path packages/tools/src/security.ts
// Fixture of the security rules (M0 plan 9.1).
// @fails no-eval
export const a = eval('1');
// @fails no-new-func
export const b = new Function('return 1');
// @fails no-new-func
export const c = Function('return 1');
// @fails local/no-unsafe-apis openExternal
shell.openExternal('https://example.org');
// @fails local/no-unsafe-apis openExternal
export const { openExternal } = shell;
// @fails local/no-unsafe-apis sendSync
export const d = ipcRenderer.sendSync('channel');
export const fine = shell.showItemInFolder('/tmp');

// @path packages/app/src/renderer/shared/ui/Html.tsx
// @fails local/no-unsafe-apis dangerouslySetInnerHTML
export const A = () => <div dangerouslySetInnerHTML={{ __html: 'x' }} />;
// @fails local/no-unsafe-apis dangerouslySetInnerHTML
export const B = () => createElement('div', { dangerouslySetInnerHTML: { __html: 'x' } });
export const C = () => <div>text</div>;
