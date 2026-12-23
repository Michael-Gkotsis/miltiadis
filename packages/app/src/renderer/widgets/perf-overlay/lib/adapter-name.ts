/** `ANGLE (vendor, adapter, driver)`, the form of Chromium on every system. */
const ANGLE = /^ANGLE \([^,]*, (.*), [^,]*\)$/;

/** The adapter's own name out of what WebGL calls its renderer. */
export const adapterName = (renderer: string): string => ANGLE.exec(renderer)?.[1] ?? renderer;

/** What WebGPU says of an adapter; a browser may leave the longer names empty. */
export const webgpuName = (adapter: {
  readonly vendor: string;
  readonly architecture: string;
  readonly device: string;
  readonly description: string;
}): string =>
  adapter.description || adapter.device || `${adapter.vendor} ${adapter.architecture}`.trim();
