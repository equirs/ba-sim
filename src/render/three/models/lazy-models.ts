import type { LoadedModel, ModelLoader } from "./cache-models";

/** A model the view loads on demand: null when the export has none, or "loading" until it arrives. */
export type LoadState<T> = T | "loading" | null;

/** A model merged from export files, keyed by those files. */
export interface GearModel {
  readonly key: string;
  readonly model: LoadedModel;
}

/** Loads each set of export files the first time the view asks for it. */
export class LazyModels {
  private readonly models = new Map<string, LoadState<LoadedModel>>();

  constructor(private readonly load: ModelLoader) {}

  /** Returns the files merged into one model, starting the load the first time. */
  get(files: readonly string[]): LoadState<GearModel> {
    const key = files.join("+");
    if (!this.models.has(key)) {
      this.models.set(key, "loading");
      void this.load(files).then((model) => this.models.set(key, model));
    }
    const model = this.models.get(key)!;
    return model === null || model === "loading" ? model : { key, model };
  }
}
