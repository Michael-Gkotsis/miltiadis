/** The text of a frozen file, which Vite gives a test for an import that ends in `?raw`. */
declare module '*.json?raw' {
  const text: string;
  export default text;
}
