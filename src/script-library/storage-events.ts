/** Calls the listener when another window of this site changes the key in local storage. */
export function watchKey(key: string, listener: () => void): void {
  window.addEventListener("storage", (event) => {
    if (event.key === key) {
      listener();
    }
  });
}
