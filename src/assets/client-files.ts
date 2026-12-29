import { LoadProgress } from "./load-progress";

// where the game's exported art is served from: VITE_ASSET_URL when set, else the dev server's local internal/art/
// folder. A build without either has no game art, so the page draws its plain stand-ins
const configured: string | undefined = import.meta.env.VITE_ASSET_URL;
const BASE_URL = configured || (import.meta.env.DEV ? "internal/art" : null);

/** Whether this build has a place to load the game's art from. */
export const HAS_CLIENT_FILES = BASE_URL !== null;

/** The progress of every file of the game's art requested so far. */
export const clientFileProgress = new LoadProgress();

/** Loads the download size of each file, which the upload script lists, so progress can count bytes. */
export async function loadClientFileSizes(): Promise<void> {
  clientFileProgress.setSizes(
    await read("sizes.json", (response) => response.json() as Promise<Record<string, number>>),
  );
}

/** Fetches a file of the game's art (e.g. "cache-gui/sprite-1017.png"), or returns null when it can't be loaded. */
export function fetchClientFile(path: string): Promise<Blob | null> {
  return clientFileProgress.track(
    path,
    read(path, (response) => response.blob()),
  );
}

/** Fetches and parses a JSON file of the game's art, or returns null when it can't be loaded. */
export function fetchClientJson<T>(path: string): Promise<T | null> {
  return clientFileProgress.track(
    path,
    read(path, (response) => response.json() as Promise<T>),
  );
}

async function read<T>(path: string, parse: (response: Response) => Promise<T>): Promise<T | null> {
  if (BASE_URL === null) {
    return null;
  }
  try {
    const response = await fetch(`${BASE_URL}/${path}`);
    return response.ok ? await parse(response) : null;
  } catch {
    // e.g. offline, or the page itself, which the dev server returns for a missing file
    return null;
  }
}
