/**
 * The visible strings of the graphics messages, in one place until the message catalogue (M00-T19).
 *
 * @remarks
 * Owns: the English texts of the approved mockup (`docs/design/mockups/s_nogfx.py`).
 * Does not own: showing them.
 */
export const MESSAGES = {
  softwareTitle: 'The map runs without graphics acceleration',
  softwareText:
    'This computer gives the map a software renderer, so panning and large scenarios will be slow. Planning, analysis and simulation results are not affected.',
  dismiss: 'Dismiss',
  blockedTitle: 'The map cannot start on this computer',
  blockedText:
    'Miltiadis needs hardware WebGL2 to draw the map. This computer reports none. Update the graphics driver or enable hardware acceleration, then restart. Your scenarios are safe and can still be opened on another computer.',
  retry: 'Retry',
  blockedDetail: 'Graphics class: none · WebGL2 not available',
} as const;
