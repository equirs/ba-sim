import type * as monaco from "monaco-editor";
import type { Monaco } from "../monaco-setup";
import { scriptAnalysis } from "../worker/script-analysis";

/**
 * Adds folds by syntax to TypeScript files. Monaco has none, and its folds by indentation don't say which are imports,
 * which `foldingImportsByDefault` needs.
 */
export function registerFolding(monaco: Monaco): void {
  const { FoldingRangeKind } = monaco.languages;
  const kinds: Partial<Record<string, monaco.languages.FoldingRangeKind>> = {
    imports: FoldingRangeKind.Imports,
    comment: FoldingRangeKind.Comment,
  };
  monaco.languages.registerFoldingRangeProvider("typescript", {
    provideFoldingRanges: async (model) => {
      const analysis = await scriptAnalysis(monaco, model);
      const ranges = await analysis.foldingRanges(model.uri.toString());
      return ranges.map(({ start, end, kind }) => ({ start, end, ...(kinds[kind] && { kind: kinds[kind] }) }));
    },
  });
}
