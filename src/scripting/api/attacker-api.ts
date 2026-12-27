import type { AttackStyle } from "../../sim/wave/calls";
import { plannedSpecRolls } from "../../sim/combat/spec-rolls";
import { specKillChance, type KillingSpec } from "../../sim/combat/spec-odds";
import { fighterCounts, rangerCounts } from "../../sim/waves";
import type { EggItem, ItemKind, PotionKind, WeaponKind } from "../../sim/items/items";
import { boostTicksLeft } from "../../sim/items/potions";
import type { CombatKind } from "../../sim/penance/combat-npcs/combat-npc";
import { roleLevel } from "../../sim/player/role-level";
import type { Game } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import type { Slot } from "../../sim/player/scroll-order";
import type { Command } from "../../sim/commands/commands";
import type * as BaSim from "../../ba-sim/core/api";
import { Clicks } from "./clicks";
import type { TeamMember } from "../views/game-view";
import { PlayerApi } from "./player-api";
import { PlayerView } from "../views/player-view";
import type { SeatsShared } from "../run/team-plans";

export class AttackerApi extends PlayerApi<AttackStyle, EggItem> implements BaSim.AttackerApi {
  override readonly me: AttackerView;
  override readonly clicks: AttackerClicks;

  constructor(game: Game, me: TeamMember, team: readonly TeamMember[], shared: SeatsShared | null = null) {
    super(game, me, team, shared);
    this.me = new AttackerView(game, me.player, me.slot);
    this.clicks = new AttackerClicks(me.player);
  }
}

export class AttackerClicks extends Clicks implements BaSim.AttackerClicks {
  takeArrows(): Command {
    return { type: "interact", target: { kind: "attacker-dispenser" } };
  }

  attack({ kind, id }: { readonly kind: CombatKind; readonly id: number }): Command {
    return { type: "interact", target: { kind: "attack", npc: kind, id } };
  }

  attackStyle(button: number): Command {
    return { type: "attack-style", button };
  }

  toggleSpec(): Command {
    return { type: "toggle-spec" };
  }
}

export class AttackerView extends PlayerView implements BaSim.AttackerView {
  readonly #game: Game;
  readonly #player: Player;

  constructor(game: Game, player: Player, slot: Slot) {
    super(game, player, slot);
    this.#game = game;
    this.#player = player;
  }

  get weapon(): WeaponKind | null {
    return this.#player.equipment.weapon;
  }

  get specEnergy(): number {
    return this.#player.spec.energy;
  }

  get specArmed(): boolean {
    return this.#player.spec.armed;
  }

  get attackReadyOn(): number {
    return this.#player.attackReadyOn;
  }

  boostTicks(potion: PotionKind): number {
    return boostTicksLeft(this.#player, potion, this.#game.ticks);
  }

  get xpDrops(): BaSim.XpDropView[] {
    return this.#game.xpGains
      .filter(({ player }) => player === this.#player)
      .map(({ tick, damage, targets }) => ({
        tick,
        damage,
        target: targets.length === 1 ? { kind: targets[0]!.kind, id: targets[0]!.id } : null,
      }));
  }

  styleFor(weapon: WeaponKind | null): number {
    return this.#player.styleFor(weapon);
  }

  specKillChance(weapon: KillingSpec, target: CombatKind, call: AttackStyle, wield: readonly ItemKind[] = []): number {
    const { wave } = this.#game.options;
    const counts = target === "fighter" ? fighterCounts(wave) : rangerCounts(wave);
    const rolls = plannedSpecRolls(this.#player, this.#game.ticks, { weapon, wield, call });
    return specKillChance(weapon, rolls, counts, roleLevel(this.#game.options, "attacker"));
  }
}
