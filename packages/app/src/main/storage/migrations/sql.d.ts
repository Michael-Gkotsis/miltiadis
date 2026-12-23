/** A migration's SQL text, taken into the bundle by Vite, which also serves the tests. */
declare module '*.sql?raw' {
  const text: string;
  export default text;
}
