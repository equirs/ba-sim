/**
 * Asks for a refresh when a part of the page that loads later (e.g. the 3D view) fails to. A deploy removes the files
 * that pages opened before it still link to.
 */
export function promptRefreshOnFailedLoad(): void {
  // Vite's event for a dynamic import that fails
  window.addEventListener("vite:preloadError", () => showPrompt(), { once: true });
}

function showPrompt(): void {
  const prompt = document.createElement("div");
  prompt.className = "refresh-prompt";
  prompt.setAttribute("role", "alert");
  const refresh = document.createElement("button");
  refresh.type = "button";
  refresh.className = "button";
  refresh.textContent = "Refresh";
  refresh.addEventListener("click", () => location.reload());
  prompt.append("Part of the page didn't load. BA Sim may have been updated.", refresh);
  document.body.append(prompt);
}
