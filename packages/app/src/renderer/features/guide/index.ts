/**
 * The guide inside the application: how it is used, and how map packs are made (ADR-0086).
 *
 * @remarks
 * Owns: the public API of the `guide` slice: its button and the guide itself, beside the map or over the
 * whole window.
 * Does not own: opening it from a window or a card, and what its buttons start (`shared/guide-door`), or
 * where it stands (`widgets/top-bar`, `app/workspace-slots.tsx`).
 * Runs in: Electron renderer. The chapters are a chunk of their own.
 */
export { Guide } from './ui/guide.tsx';
export { GuideButton } from './ui/guide-button.tsx';
