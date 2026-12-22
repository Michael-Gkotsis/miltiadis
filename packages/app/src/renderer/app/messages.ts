/**
 * The visible strings of the application layer, in one place until the message catalogue (M00-T19).
 *
 * @remarks
 * Owns: the English texts of the fallback after a render error.
 * Does not own: the graphics messages (`map-host/messages.ts`).
 */
export const MESSAGES = {
  failedTitle: 'This workspace stopped working',
  failedText: 'Reload the workspace to continue.',
  reload: 'Reload this workspace',
} as const;
