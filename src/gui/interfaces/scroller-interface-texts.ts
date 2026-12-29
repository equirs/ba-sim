import type { ForcingItem } from "../../sim/items/items";

// The text the server sets in each interface. Lines are keyed by child widget.

type NoteItem = Exclude<ForcingItem, "stone-tablet">;

/** The note's lines in interface 222, from child 1 to 11. */
export const NOTE_LINES: Readonly<Record<NoteItem, Readonly<Record<number, string>>>> = {
  "scrawled-note": {
    2: "Glough,",
    4: "Sasoine ut polis laquin, is",
    5: "ta lemoncas tandus lovos",
    6: "eis ta vimus. Mi cura tutas",
    7: "encandum matorem",
    8: "pro mekum mi pos kriw ipi kosa.",
    10: "Kom prima, ipi lova pro ...",
  },
  // broken into lines like the scrawled note's, which is a guess
  "translated-note": {
    2: "Glough,",
    4: "It took some persuading, but",
    5: "the monk has finally shown",
    6: "me the route. I have managed",
    7: "to find a replacement pilot to",
    8: "fill my post while we are away.",
    10: "At dawn, we head to...",
  },
};

/** The Mount Quidamortem tablet's lines in interface 748, from child 3 to 13: the Old One text and its translation. */
export const TABLET_LINES: Readonly<Record<number, string>> = {
  6: "Amok miki. Tal toka kemo. Lini toka makt. Tal tlane osto ates ikam.",
  8:
    "<col=32b5ff>Few</col> <col=33cc59>time</col>. <col=33cc59>Soul</col> <col=32b5ff>holder</col> " +
    "<col=33cc59>success</col>. <col=32b5ff>Transfer</col> <col=32b5ff>holder</col> <col=33cc59>north</col>. " +
    "<col=33cc59>Life</col> <col=33cc59>garden</col>",
  9: "<col=33cc59>below</col> <col=33cc59>lake</col> <col=33cc59>island</col>.",
};

/** The message box (229) a note's second opens. Both notes behave the same. */
export const NOTE_SECOND_TEXT = "The rest of the note has been destroyed by the fire.";

/** The item box (193) the tablet's second opens, beside the word translations stuck to it. */
export const TABLET_SECOND_TEXT = "As you finish reading, you spot a note stuck to the back<br>of the tablet.";

/** The message box (229) the shrink-me-quick opens as its stall ends. */
export const SHRINK_TEXT =
  "The potion tastes vile, but seems to have no effect. You will need to<br>" +
  "be standing in a magically prepared area for this to work.";

/** The message box (229) BA opens for a prayer click. */
export const PRAYER_TEXT = "The barbarians forbid the use of prayer in their arena as they don't value such methods!";
