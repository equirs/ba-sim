import type { Role } from "../../../../sim/game";
import type { ClipName } from "../model-animations";

/** An item's or kit's models unposed, as the cache export's rig mode writes them. */
export interface ExportedRig {
  /** Each vertex's x, y and z in model units, with the cache's axes. */
  readonly vertices: number[];
  /** Each vertex's label, which frames move it by, or -1 in a model without labels. */
  readonly labels: number[];
  /** The vertex at each drawn triangle corner. */
  readonly indices: number[];
  /** Packed HSL colors, lit as the client lights the model, one per triangle corner. */
  readonly hsl: number[];
  readonly priorities: number[];
  /** Each drawn face's transparency, 0 opaque to 255 clear, on models with any. */
  readonly faceAlphas?: number[];
  /** Each drawn face's alpha label, which fading frames change its transparency by, or -1. */
  readonly alphaLabels?: number[];
  readonly textures?: number[];
  readonly layers?: number[];
  readonly uvs?: number[];
}

/** A wearable item's rig file, the appearance slot it fills and the slots it hides. */
export interface RigItem {
  readonly file: string;
  readonly slot: number;
  readonly hides: readonly number[];
}

/** Sequence ids by clip name. */
export type ClipTable = Partial<Record<ClipName, number>>;

/** The rig mode's manifest of players' parts and the sequences they play. */
export interface RigManifest {
  readonly items: Readonly<Record<string, RigItem>>;
  /** Each role's icon, in the jaw slot. */
  readonly roles: Readonly<Record<Role, RigItem>>;
  /** Each default kit's file by the appearance slot it fills. */
  readonly kits: Readonly<Record<string, string>>;
  readonly clips: {
    readonly base: ClipTable;
    /** The venator bow's own movement poses, which replace the base ones. */
    readonly venator: ClipTable;
    /** The base clips the venator bow lacks. */
    readonly sidesteps: readonly ClipName[];
    readonly unarmed: ClipTable;
    readonly attacks: Readonly<Record<string, ClipTable>>;
    /** The flinches of worn items that change it. */
    readonly hits: Readonly<Record<string, number>>;
    readonly actions: ClipTable;
    /** Each skillcape's Skill Cape emote sequence, by item. */
    readonly capes: Readonly<Record<string, number>>;
  };
  /** The rig files of items sequences put in a hand, by item id. */
  readonly held: Readonly<Record<string, string>>;
}

/** A framemap: each group's transform type and the labels it moves. */
export interface Framemap {
  readonly types: readonly number[];
  readonly maps: readonly (readonly number[])[];
}

/** A frame's transforms, in fours: group, then x, y and z. */
export interface Frame {
  readonly framemap: number;
  readonly transforms: readonly number[];
}

export interface Sequence {
  readonly frames: readonly number[];
  /** Each frame's length in client cycles (20 ms). */
  readonly lengths: readonly number[];
  /** A playing sequence only gives way to one with at least its priority. */
  readonly priority: number;
  /** The groups a movement pose drives while the sequence plays over it. */
  readonly interleave?: readonly number[];
  /** The item the sequence holds in each hand, plus 512; 0 empties the hand and -1 leaves it. */
  readonly rightHand: number;
  readonly leftHand: number;
}

/** Every sequence players play, with the frames and framemaps they use. */
export interface RigSequences {
  readonly framemaps: Readonly<Record<string, Framemap>>;
  readonly frames: Readonly<Record<string, Frame>>;
  readonly sequences: Readonly<Record<string, Sequence>>;
}
