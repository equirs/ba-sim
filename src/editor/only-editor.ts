// names the lock that the one editor holds, and the channel that asks it to close
const NAME = "ba-sim.only-editor";
// closing the other window takes a moment, so the notice waits this long rather than flashing
const NOTICE_DELAY_MS = 500;

/**
 * Closes the script editor open in another window, and resolves once this is the only one. An editor with unsaved edits
 * stays open, and this window's overlay says so until the user closes it.
 */
export async function becomeOnlyEditor(overlay: HTMLElement, hasUnsaved: () => boolean): Promise<void> {
  const channel = new BroadcastChannel(NAME);
  channel.addEventListener("message", () => {
    if (!hasUnsaved()) {
      window.close();
    }
  });
  // browsers only offer locks on https and localhost
  if (!window.isSecureContext) {
    return;
  }
  channel.postMessage("take over");
  const notice = setTimeout(() => {
    overlay.textContent = "The script editor is open in another window. Close it to edit here.";
  }, NOTICE_DELAY_MS);
  await acquireLock();
  clearTimeout(notice);
}

// resolves once this window holds the lock, which it keeps until it closes
function acquireLock(): Promise<void> {
  return new Promise((acquired) => {
    void navigator.locks.request(NAME, () => {
      acquired();
      return new Promise<never>(() => {});
    });
  });
}
