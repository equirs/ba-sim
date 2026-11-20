import { isArrow, type Arrow, type GearKind, type WeaponKind } from "../items";
import {
  clashingSlot,
  GEAR,
  sumBonuses,
  sumDefence,
  type Bonuses,
  type DefenceBonuses,
  type EquipmentSlot,
} from "./gear";
import type { VoidSet } from "./rolls";

/** An item in an equipment slot. Only ammo stacks above 1. */
export interface WornItem {
  readonly kind: GearKind;
  readonly quantity: number;
}

const VOID_HELMS: Partial<Record<GearKind, VoidSet>> = { "void-ranger-helm": "ranged", "void-melee-helm": "melee" };

/** A player's worn equipment. */
export class Equipment {
  private readonly worn = new Map<EquipmentSlot, WornItem>();

  get(slot: EquipmentSlot): WornItem | null {
    return this.worn.get(slot) ?? null;
  }

  get weapon(): WeaponKind | null {
    return (this.worn.get("weapon")?.kind as WeaponKind | undefined) ?? null;
  }

  get ammo(): Arrow | null {
    const kind = this.worn.get("ammo")?.kind;
    return kind !== undefined && isArrow(kind) ? kind : null;
  }

  get ammoCount(): number {
    return this.worn.get("ammo")?.quantity ?? 0;
  }

  get bonuses(): Bonuses {
    return sumBonuses([...this.worn.values()].map((item) => item.kind));
  }

  get defence(): DefenceBonuses {
    return sumDefence([...this.worn.values()].map((item) => item.kind));
  }

  /** Returns the void set worn, which needs the helm, top, robe and gloves. */
  get voidSet(): VoidSet {
    const has = (slot: EquipmentSlot, kind: GearKind) => this.worn.get(slot)?.kind === kind;
    const body = has("body", "elite-void-top") && has("legs", "elite-void-robe") && has("hands", "void-knight-gloves");
    const helm = this.worn.get("head")?.kind;
    return body && helm !== undefined ? (VOID_HELMS[helm] ?? null) : null;
  }

  /**
   * Wears the item in its slot and returns what it replaced, its own slot's item first. Ammo of the kind already worn
   * adds to the stack.
   */
  wear(kind: GearKind, quantity = 1): WornItem[] {
    const { slot } = GEAR[kind];
    const replaced = this.get(slot);
    if (replaced?.kind === kind && slot === "ammo") {
      this.worn.set(slot, { kind, quantity: replaced.quantity + quantity });
      return [];
    }
    const off = this.replacedBy(kind);
    const clashing = clashingSlot(kind, this.weapon);
    if (clashing !== null) {
      this.worn.delete(clashing);
    }
    this.worn.set(slot, { kind, quantity });
    return off;
  }

  /** Returns what wearing the item would take off, its own slot's item first. */
  replacedBy(kind: GearKind): WornItem[] {
    const own = this.get(GEAR[kind].slot);
    if (own?.kind === kind && GEAR[kind].slot === "ammo") {
      return [];
    }
    const clashing = clashingSlot(kind, this.weapon);
    return [own, clashing === null ? null : this.get(clashing)].filter((item) => item !== null);
  }

  /** Empties the slot and returns what was in it. */
  takeOff(slot: EquipmentSlot): WornItem | null {
    const item = this.get(slot);
    this.worn.delete(slot);
    return item;
  }

  /** Uses up to `count` of the worn ammo and returns how many it used. */
  useAmmo(count: number): number {
    const ammo = this.worn.get("ammo");
    const used = Math.min(count, ammo?.quantity ?? 0);
    if (ammo !== undefined && used === ammo.quantity) {
      this.worn.delete("ammo");
    } else if (ammo !== undefined) {
      this.worn.set("ammo", { kind: ammo.kind, quantity: ammo.quantity - used });
    }
    return used;
  }
}
