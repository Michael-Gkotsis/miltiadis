/** The visible strings of the slice, in one place until the message catalogue (M00-T19). */
export const MESSAGES = {
  version: (version: string): string => `v${version}`,
} as const;
