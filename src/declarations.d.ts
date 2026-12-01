declare global {
  interface Global {
    TextEncoder: typeof TextEncoder;
  }
}

declare module "*.html" {
  const content: string;
  export default content;
}
