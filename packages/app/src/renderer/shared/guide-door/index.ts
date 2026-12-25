/**
 * The way into the guide from anywhere in the renderer, and out of it into the tools (ADR-0086).
 *
 * @remarks
 * Owns: the public API of the `guide-door` segment of `shared`: where the guide stands open, the places in
 * it that the application links to, `GuideLink`, and what the buttons in its chapters start.
 * Does not own: the chapters or how they are shown (`features/guide`), or what a tool does (the slice that
 * offers it).
 * Runs in: Electron renderer.
 *
 * A feature may not import another one, so both sides meet here: a window links to a chapter, and a slice
 * offers its actions to the chapters.
 */
export { createGuideDoor, GUIDE_CHAPTERS, GUIDE_LINKS } from './guide-door.ts';
export type {
  GuideAction,
  GuideChapter,
  GuideDoor,
  GuideLinkId,
  GuideOffer,
  GuidePlace,
  GuideState,
} from './guide-door.ts';
export { GuideDoorProvider, useGuideDoor, useGuideOffers } from './guide-context.tsx';
export { GuideLink } from './guide-link.tsx';
