# API report: `window.bridge`

Everything the preload gives the page (STD-SEC-07, STD-CMT-18). Written by
`src/preload/bridge.test.ts`, which fails when this file is stale. After a wanted change run
`pnpm exec vitest run packages/app/src/preload -u`. A new line needs the owner.

- `bridge.app.getBuildInfo`: invoke `app:getBuildInfo` with `{}`
- `bridge.app.restart`: invoke `app:restart` with `{}`
- `bridge.settings.get`: invoke `settings:get` with `{ key }`
- `bridge.settings.set`: invoke `settings:set` with `{ key, value }`
- `bridge.settings.onChanged`: listen to `settings:changed`
- `bridge.perf.mark`: invoke `perf:mark` with `{ name, tMs }`
- `bridge.diagnostics.log`: invoke `diagnostics:log` with `{ level, event, data }`
- `bridge.diagnostics.exportBundle`: invoke `diagnostics:export` with `{}`
- `bridge.diagnostics.onFault`: listen to `diagnostics:fault`
- `bridge.probe.begin`: invoke `probe:begin` with `{}`
- `bridge.probe.sample`: invoke `probe:sample` with `{ label }`
- `bridge.probe.finish`: invoke `probe:finish` with `{ rendererPart }`
- `bridge.packs.list`: invoke `packs:list` with `{ sort, after, limit }`
- `bridge.packs.get`: invoke `packs:get` with `{ item }`
- `bridge.packs.recent`: invoke `packs:recent` with `{ limit }`
- `bridge.packs.open`: invoke `packs:open` with `{ item }`
- `bridge.packs.openFolder`: invoke `packs:openFolder` with `{}`
- `bridge.packs.openZip`: invoke `packs:openZip` with `{}`
- `bridge.packs.openDropped`: invoke `packs:openDropped` with `{ path }`
- `bridge.packs.cancelUnpack`: invoke `packs:cancelUnpack` with `{}`
- `bridge.packs.onUnpacking`: listen to `packs:unpacking`
- `bridge.packs.close`: invoke `packs:close` with `{ mountId }`
- `bridge.packs.delete`: invoke `packs:delete` with `{ item }`
- `bridge.packs.addHeights`: invoke `packs:addHeights` with `{ 0 }`
- `bridge.packs.removeHeights`: invoke `packs:removeHeights` with `{ mountId, patchId }`
- `bridge.newPack.chooseFiles`: invoke `newPack:chooseFiles` with `{ purpose }`
- `bridge.newPack.addDropped`: invoke `newPack:addDropped` with `{ purpose, paths }`
- `bridge.newPack.preview`: invoke `newPack:preview` with `{ 0 }`
- `bridge.newPack.build`: invoke `newPack:build` with `{ 0 }`
- `bridge.newPack.cancel`: invoke `newPack:cancel` with `{ purpose, forget }`
- `bridge.newPack.onProgress`: listen to `newPack:progress`
- `bridge.library.listRoots`: invoke `library:listRoots` with `{}`
- `bridge.library.addRoot`: invoke `library:addRoot` with `{}`
- `bridge.library.removeRoot`: invoke `library:removeRoot` with `{ rootId }`
- `bridge.library.rescan`: invoke `library:rescan` with `{}`
- `bridge.library.listProblems`: invoke `library:listProblems` with `{ after, limit }`
- `bridge.library.onChanged`: listen to `catalogue:changed`
- `bridge.clipboard.writeText`: invoke `clipboard:writeText` with `{ text }`
- `bridge.drawings.openFile`: invoke `drawings:openFile` with `{}`
- `bridge.export.saveFile`: invoke `export:saveFile` with `{ kind, name, bytes }`
- `bridge.projects.list`: invoke `projects:list` with `{}`
- `bridge.projects.create`: invoke `projects:create` with `{ head, entries }`
- `bridge.projects.open`: invoke `projects:open` with `{ uid }`
- `bridge.projects.openFile`: invoke `projects:openFile` with `{}`
- `bridge.projects.autosave`: invoke `projects:autosave` with `{ 0 }`
- `bridge.projects.saveFile`: invoke `projects:saveFile` with `{ isElsewhere, mayReplace }`
- `bridge.projects.remove`: invoke `projects:remove` with `{ uid }`
- `bridge.projects.versions`: invoke `projects:versions` with `{}`
- `bridge.projects.keepVersion`: invoke `projects:keepVersion` with `{ name }`
- `bridge.projects.changeVersion`: invoke `projects:changeVersion` with `{ n, change }`
- `bridge.projects.goBack`: invoke `projects:goBack` with `{ n }`
- `bridge.projects.openVersion`: invoke `projects:openVersion` with `{ n, name }`
