// the messages the game sends as spam, which the Game tab's filter hides
const SPAM: readonly RegExp[] = [
  /^You fixed the Penance Runner trap\.$/,
  /^You drink some of your /,
  /^You have \d+ doses? of potion left\.$/,
  /^You have finished your potion\.$/,
  /^You filled the vial\.$/,
  /^Your vial has been filled\.$/,
  /^You attempt to light the Jogre bones\.$/,
  /^The fire catches and the bones begin to burn\.$/,
  /^The locator orb is unstable and hurts you as you use it\.$/,
];

/** Returns whether the Game tab's filter hides the game message. */
export function isSpam(text: string): boolean {
  return SPAM.some((pattern) => pattern.test(text));
}
