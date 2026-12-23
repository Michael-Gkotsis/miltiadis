/** `ANGLE (vendor, adapter, driver)`, the form of Chromium on every system. */
const ANGLE = /^ANGLE \([^,]*, (.*), [^,]*\)$/;

/** The adapter's own name out of what WebGL calls its renderer. */
export const adapterName = (renderer: string): string => ANGLE.exec(renderer)?.[1] ?? renderer;
