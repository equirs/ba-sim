// types for the untyped Monaco files the TypeScript worker is built from

declare module "monaco-editor/internal/common/initialize" {
  export function initialize(create: (context: unknown, createData: unknown) => object): void;
}

declare module "monaco-editor/languages/features/typescript/lib/typescriptServices" {
  export const typescript: typeof import("typescript");
}

declare module "monaco-editor/languages/features/typescript/tsWorker" {
  import type { LanguageService } from "typescript";

  export class TypeScriptWorker {
    constructor(context: unknown, createData: unknown);
    getLanguageService(): LanguageService;
    getScriptText(fileName: string): Promise<string | undefined>;
  }
}
