/**
 * Views of the map with a name, and the view that a project is opened with (`docs/plans/map-finish.md`
 * section 4).
 *
 * @remarks
 * Owns: the public API of the `named-views` slice.
 * Does not own: moving the map (`shared/map-adapter`), or where the button stands (`widgets/map-canvas`).
 * Runs in: Electron renderer, in the chunk of the workspace's parts.
 */
export { keepPresentView } from './model/present-view.ts';
export { createNamedViews, type NamedView, type NamedViews } from './model/named-views.ts';
export { MAP_PART } from './model/map-part.ts';
export { ViewsButton } from './ui/views-button.tsx';
