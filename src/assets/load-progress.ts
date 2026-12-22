export interface LoadedShare {
  /** From 0 to 1. */
  readonly share: number;
  /** Null when the files' sizes are unknown, and the share counts files instead. */
  readonly bytes: { readonly loaded: number; readonly total: number } | null;
}

/** Tracks how much of the requested files has loaded. */
export class LoadProgress {
  private readonly requested = new Set<string>();
  private readonly finished = new Set<string>();
  private sizes: Readonly<Record<string, number>> | null = null;

  setSizes(sizes: Readonly<Record<string, number>> | null): void {
    this.sizes = sizes;
  }

  /** Counts the file as requested now, and as finished once the promise resolves. */
  async track<T>(path: string, loading: Promise<T>): Promise<T> {
    this.requested.add(path);
    const loaded = await loading;
    this.finished.add(path);
    return loaded;
  }

  current(): LoadedShare {
    const { sizes } = this;
    if (sizes === null) {
      return { share: ratio(this.finished.size, this.requested.size), bytes: null };
    }
    const sum = (paths: Iterable<string>) => [...paths].reduce((bytes, path) => bytes + (sizes[path] ?? 0), 0);
    const bytes = { loaded: sum(this.finished), total: sum(this.requested) };
    return { share: ratio(bytes.loaded, bytes.total), bytes };
  }
}

function ratio(part: number, whole: number): number {
  return whole === 0 ? 0 : part / whole;
}
