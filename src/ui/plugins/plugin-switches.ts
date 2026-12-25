import { required } from "../dom";

/** Returns the switches of each plugin and of the sections in one, without the one for all plugins. */
export function pluginSwitches(root: HTMLElement): HTMLInputElement[] {
  return [...root.querySelectorAll<HTMLInputElement>(".plugin .plugin__switch")];
}

/** Returns whether the plugin applies: its switch is on, and so is the one for all plugins. */
export function isPluginOn(pluginSwitch: HTMLInputElement): boolean {
  return pluginSwitch.checked && !pluginSwitch.disabled;
}

/** Binds the switch for all plugins, which disables theirs while it's off. They keep their own states. */
export function bindAllPluginsSwitch(root: HTMLElement): void {
  const all = required<HTMLInputElement>(root, "[data-setting=plugins-enabled]");
  const switches = pluginSwitches(root);
  const disable = () => switches.forEach((pluginSwitch) => (pluginSwitch.disabled = !all.checked));
  all.addEventListener("change", () => {
    disable();
    // each plugin listens to its own switch. Without bubbling, the settings save only once
    switches.forEach((pluginSwitch) => pluginSwitch.dispatchEvent(new Event("change")));
  });
  disable();
}
