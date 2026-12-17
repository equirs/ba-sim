import type { EggColor } from "../../sim/cannon/cannon";
import type { Tile } from "../../sim/tile";
import type { Command } from "../../sim/commands/commands";
import type { Game } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import { targetTile } from "../../sim/commands/interactions";
import { Camera, type Point } from "../camera";
import { tileTargets } from "../click-targets";
import { eggPlace } from "../motion/egg-flights";
import { projectilePlace } from "../motion/projectile-path";
import { paintCombatNpcs } from "./combat-npc-painter";
import { hidesDead } from "../entity-hider";
import { paintHealers } from "./healer-painter";
import { paintCountLabel, paintGroundItems } from "./ground-painter";
import { hopperEggLabels, tileLabels } from "../motion/count-labels";
import { indicatedTiles, ROLE_COLORS } from "../tile-indicators";
import { paintTile } from "../tile-paint";
import { drawnGroundItems } from "../motion/ground-stacks";
import { paintHighlights } from "./highlight-painter";
import { paintMarkedShapes } from "./marked-shape-painter";
import { actorAlong, positionAlong } from "../motion/interpolate";
import { paintMap } from "../map-painter";
import { showsChunkLines } from "../chunk-lines";
import { paintMarkers } from "./marker-painter";
import { paintObjects } from "./object-painter";
import { LOS_OPACITY, PALETTE } from "../palette";
import { actorOpacity } from "./render-fade";
import { paintRunners } from "./runner-painter";
import { trapOutlines } from "../trap-outlines";
import type {
  ActorAnchor,
  ClickTarget,
  DisplayOptions,
  Frame,
  GameView,
  OverheadNpc,
  PlayerAnchor,
  TargetQuery,
} from "../view";
import { projectilesOf } from "../motion/projectiles";
import { ActorStacks } from "../actor-stacks";
import { CameraPan } from "./camera-pan";

// the click targets that are players or npcs
const ACTOR_TARGETS = new Set<ClickTarget["kind"]>(["player", "runner", "healer", "fighter", "ranger"]);

// teammates show fainter than the player whose view this is
const TEAMMATE_OPACITY = 0.55;

// how much each mouse wheel notch zooms the top-down view
const ZOOM_STEP = 1.1;

// a projectile's drawn length, in tiles
const PROJECTILE_LENGTH = 0.4;
// the size of an egg in flight, in tiles
const EGG_RADIUS = 0.25;
const EGG_FILLS: Record<EggColor, string> = { red: PALETTE.eggRed, green: PALETTE.eggGreen, blue: PALETTE.eggBlue };

/** Draws the game top-down onto a 2D canvas, following your player. */
export class CanvasRenderer implements GameView {
  readonly camera = new Camera();
  private readonly ctx: CanvasRenderingContext2D;
  private readonly pan: CameraPan;
  // when the last frame drew, in ms
  private lastFrame: number | null = null;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly options: DisplayOptions,
  ) {
    const ctx = canvas.getContext("2d");
    if (ctx === null) {
      throw new Error("2D canvas is not supported");
    }
    this.ctx = ctx;
    this.pan = new CameraPan(canvas, this.camera);
  }

  /** Draws a frame. The destination shows as soon as it is clicked, as the OSRS client's flag does. */
  render(frame: Frame): void {
    const { game, player, progress, preview, editorTiles, markers, sightLines } = frame;
    this.resize();
    const { ctx, camera, options } = this;
    const playerAt = positionAlong(player.previousPosition, player.stepsThisTick, progress);
    this.follow(playerAt, frame.playing);

    ctx.fillStyle = PALETTE.void;
    ctx.fillRect(0, 0, camera.width, camera.height);
    paintMap(ctx, camera, game.map, showsChunkLines(options.chunkLines, game, player));
    if (sightLines !== null) {
      sightLines.visible.forEach((t) => this.fillTile(t, options.losColor, LOS_OPACITY));
      this.outlineTile(sightLines.origin, options.losColor);
    }
    paintMarkers(ctx, camera, markers);
    paintObjects(ctx, camera, game);
    if (options.outlineDamagedTraps) {
      trapOutlines(game.traps).forEach(({ tile, color }) => this.outlineTile(tile, color));
    }
    paintGroundItems(ctx, camera, drawnGroundItems(game, player), tileLabels(game, player, options));
    if (options.showHopperEggs) {
      hopperEggLabels(game, player).forEach((label) => paintCountLabel(ctx, camera, label));
    }
    paintMarkedShapes(ctx, camera, frame.objectMarkers);
    paintHighlights(ctx, camera, game, frame.highlights);
    for (const t of editorTiles) {
      this.fillTile(t, PALETTE.editorTile, 0.3);
      this.outlineTile(t, PALETTE.editorTile);
    }
    if (options.showPathMarkers) {
      preview.landings.forEach((landing) => this.fillTile(landing, PALETTE.landing, 0.1));
    }
    for (const { tile: t, style } of indicatedTiles(frame)) {
      paintTile(ctx, this.tileCorners(t), style);
    }
    this.outlineNpcTrueTiles(game);
    const opacity = actorOpacity(player, options);
    // as in the 3D view, only the first actor the client added to a still stack draws
    const { drawn } = new ActorStacks(game, player, options);
    const teammates = game.participants.filter((participant) => participant.player !== player);
    for (const { player: teammate, role } of teammates.filter((participant) => drawn.has(participant.player))) {
      ctx.globalAlpha = opacity(teammate.position) * TEAMMATE_OPACITY;
      this.drawPlayer(positionAlong(teammate.previousPosition, teammate.stepsThisTick, progress), ROLE_COLORS[role]);
    }
    ctx.globalAlpha = 1;
    const own = game.participants.find((participant) => participant.player === player);
    this.drawPlayer(playerAt, own === undefined ? PALETTE.player : ROLE_COLORS[own.role]);
    const runnerInfo = { showState: options.showRunnerState, showPaths: options.showRunnerTargetLines };
    paintRunners(ctx, camera, game, { progress, ...runnerInfo, opacity, drawn });
    paintHealers(ctx, camera, { ...frame, healerInfo: options, opacity, drawn });
    paintCombatNpcs(ctx, camera, game, { progress, opacity, drawn });
    this.drawEggs(game, frame.progress);
    this.drawProjectiles(game, frame.progress);
  }

  // centers on the player, or the panned spot as it eases back toward them while the sim plays
  private follow(playerAt: Point, playing: boolean): void {
    const now = performance.now();
    if (playing && this.lastFrame !== null) {
      this.pan.recenter((now - this.lastFrame) / 1000, playerAt);
    }
    this.lastFrame = now;
    this.camera.follow(playerAt);
  }

  private outlineNpcTrueTiles(game: Game): void {
    const { options } = this;
    if (options.showNpcTrueTiles) {
      game.runners.list.forEach((runner) => this.outlineTile(runner.position, PALETTE.npcTrueTile));
      game.healers.list.forEach((healer) => this.outlineTile(healer.position, PALETTE.healerTrueTile));
    }
  }

  private drawEggs(game: Game, progress: number): void {
    const { ctx, camera } = this;
    for (const flight of game.cannon.shots) {
      const place = eggPlace(flight, { tick: game.ticks, progress }, () => 0);
      if (place !== null) {
        const { x, y } = camera.toScreen(place);
        ctx.fillStyle = EGG_FILLS[flight.color];
        ctx.beginPath();
        ctx.arc(x, y, camera.tileSize * EGG_RADIUS, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
  }

  // a short line along each projectile's heading
  private drawProjectiles(game: Game, progress: number): void {
    const { ctx, camera } = this;
    ctx.strokeStyle = PALETTE.projectile;
    ctx.lineWidth = 2;
    for (const projectile of game.shots.flatMap(projectilesOf)) {
      const place = projectilePlace(projectile, { tick: game.ticks, progress }, () => 0);
      if (place !== null) {
        const { x, y } = place.velocity;
        const scale = PROJECTILE_LENGTH / (Math.hypot(x, y) || 1);
        const head = camera.toScreen(place);
        const tail = camera.toScreen({ x: place.x - x * scale, y: place.y - y * scale });
        ctx.beginPath();
        ctx.moveTo(tail.x, tail.y);
        ctx.lineTo(head.x, head.y);
        ctx.stroke();
      }
    }
  }

  tileAt(point: Point): Tile {
    return this.camera.toTile(point);
  }

  targetsAt(point: Point, game: Game, { player }: TargetQuery): ClickTarget[] {
    const tile = this.tileAt(point);
    const targets = tileTargets(game, tile, player);
    // an actor the view hides beyond the render distance takes no clicks, as the client never drew it
    const hidden = actorOpacity(player, this.options)(tile) === 0;
    return hidden ? targets.filter(({ kind }) => !ACTOR_TARGETS.has(kind)) : targets;
  }

  // the top-down view has no heights, so overheads go above and on the npc's square
  npcAnchors(game: Game, player: Player, progress: number): ReadonlyMap<OverheadNpc, ActorAnchor> {
    const npcs: OverheadNpc[] = [...game.npcOrder(player), ...game.combat.fighter.list, ...game.combat.ranger.list];
    return new Map(
      npcs
        .filter((npc) => !hidesDead(npc, this.options.hideDeadNpcs))
        .map((npc) => {
          const middle = this.camera.toScreen(actorAlong(npc, progress));
          const head = { x: middle.x, y: middle.y - this.camera.tileSize / 2 };
          return [npc, { middle, head, top: head }];
        }),
    );
  }

  playerAnchors(game: Game, progress: number): ReadonlyMap<Player, PlayerAnchor> {
    return new Map(
      game.participants.map(({ player }) => {
        const middle = this.camera.toScreen(positionAlong(player.previousPosition, player.stepsThisTick, progress));
        const head = { x: middle.x, y: middle.y - this.camera.tileSize / 2 };
        return [player, { middle, head, top: head, aboveHead: head }];
      }),
    );
  }

  clickPoint(command: Command, game: Game): Point | null {
    if (command.type !== "walk" && command.type !== "interact") {
      return null;
    }
    const t = command.type === "walk" ? command.target : targetTile(game, command.target);
    const point = this.camera.toScreen({ x: t.x + 0.5, y: t.y + 0.5 });
    const inView = point.x >= 0 && point.y >= 0 && point.x < this.camera.width && point.y < this.camera.height;
    return inView ? point : null;
  }

  zoom(notches: number): void {
    this.camera.zoom(ZOOM_STEP ** notches);
  }

  // the top-down view always has north up
  cameraYaw(): number {
    return 0;
  }

  faceYaw(): void {
    // north is always up
  }

  setShown(shown: boolean): void {
    this.canvas.hidden = !shown;
  }

  private resize(): void {
    const ratio = window.devicePixelRatio || 1;
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (this.canvas.width !== Math.round(width * ratio) || this.canvas.height !== Math.round(height * ratio)) {
      this.canvas.width = Math.round(width * ratio);
      this.canvas.height = Math.round(height * ratio);
    }
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.camera.width = width;
    this.camera.height = height;
  }

  private outlineTile(t: Tile, color: string): void {
    const corner = this.camera.tileCorner(t);
    const size = this.camera.tileSize;
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = 2;
    this.ctx.strokeRect(corner.x + 1, corner.y + 1, size - 2, size - 2);
  }

  // the tile's north-west, north-east, south-east and south-west corners on screen
  private tileCorners(t: Tile): Point[] {
    const { x, y } = this.camera.tileCorner(t);
    const size = this.camera.tileSize;
    return [
      { x, y },
      { x: x + size, y },
      { x: x + size, y: y + size },
      { x, y: y + size },
    ];
  }

  private fillTile(t: Tile, color: string, alpha: number): void {
    const corner = this.camera.tileCorner(t);
    const size = this.camera.tileSize;
    this.ctx.fillStyle = color;
    this.ctx.globalAlpha = alpha;
    this.ctx.fillRect(corner.x, corner.y, size, size);
    this.ctx.globalAlpha = 1;
  }

  private drawPlayer(at: Point, color: string): void {
    const center = this.camera.toScreen(at);
    this.ctx.fillStyle = color;
    this.ctx.beginPath();
    this.ctx.arc(center.x, center.y, this.camera.tileSize * 0.3, 0, Math.PI * 2);
    this.ctx.fill();
  }
}
