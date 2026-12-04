/** A penance death message, written for the tick it shows on. */
export type DeathMessage = (shownOn: number) => string;

/** Holds penance death messages through a stall, as wave end checks are, and then shows them with that time. */
export class HeldDeathMessages {
  private held: DeathMessage[] = [];

  add(text: DeathMessage): void {
    this.held.push(text);
  }

  /** Returns the held messages, written for the tick, and forgets them. */
  release(tick: number): string[] {
    const texts = this.held.map((text) => text(tick));
    this.held = [];
    return texts;
  }
}
