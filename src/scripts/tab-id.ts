const STORAGE_KEY = "ba-sim.tab";

/** Returns an id for this browser tab, which it keeps when it reloads. */
export function tabId(): string {
  const id = takeSaved() ?? Math.random().toString(36).slice(2);
  // saved only on the way out, since duplicating a tab copies its session storage
  window.addEventListener("pagehide", () => save(id));
  return id;
}

function takeSaved(): string | null {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    return saved;
  } catch {
    return null;
  }
}

function save(id: string): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, id);
  } catch {
    // storage can be blocked, which gives a reloaded tab a new id
  }
}
