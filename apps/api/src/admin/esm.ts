/**
 * AdminJS ships only as ES modules while this API compiles to CommonJS. TypeScript would turn a plain
 * `import()` into `require()`, so the native import is created at run time.
 */
export const esm = new Function('name', 'return import(name)') as (name: string) => Promise<any>;
