# Where the rules come from

The code states the rules. This file says where each one was verified, so nobody retunes one by mistake. Read a file's
entries before changing its numbers, and add new ones under the file they're about.

- **Logs:** RuneLite logs of real rounds, made with debug plugins. A count such as "57 of 59" says how many logged cases
  fit.
- **In-game tests:** rounds played to answer one question, also logged.
- **Footage and recordings:** video of real rounds, and rounds played by hand in this sim.
- **Player reports:** what experienced players say happens in game, without a log to confirm it.
- **Strat rules:** how experienced players say a strat is played.
- **Seeds, waves and sweeps:** results from this sim, true for the scripts at the time.
- **Stand-ins:** guesses that fill a gap. These are the ones to correct first.
- **Scim.GG:** a combat simulator (github.com/scimgg/scimgg) whose docs cite packet captures from bosses.
- **Guides:** the OSRS Wiki, the comprehensive defender guide, BaSim, client scripts and widget dumps.

Times are seconds into the wave unless they say ticks.

## Game mechanics

### src/scripting/sightings/healer-spawns.ts

- `HealerSpawns`: Kills are the ones seen, at least as many as the spawns needed, and all of them once the end the
  healer last called, or the plan's, has come (player report)

### src/scripting/sightings/health-bars.ts

- `readableBars`: Returns the NPCs whose health bars a player can read, from their client's list of them: every moving
  one with a bar, and in a still stack the drawn one on top and the hidden one whose static bar draws over the other
  hidden ones' (player report)

### src/scripting/views/stall-knowledge.ts

- `StallKnowledge`: The call timer keeps its 30 second rhythm through stalls, while the call itself waits for the stall
  to end (player report)

### src/sim/arena-layout.ts

- `DEFENDER_DISPENSER`: in game coordinates from the plugin logs, the same in every wave unless the layout below says
  otherwise
- `eastLimit`: from BaSim; not yet seen in game logs
- `penanceBlocked`: (27,32) is confirmed in game. (12,36) and (12,37) are from a player report (2026-12-29), not yet
  confirmed in game, and are left open in wave 10, whose floor differs there.

### src/sim/cannon/cannon.ts

- `SHOOTER_COUNT_LAG`: Ticks from a shot until its egg leaves the shooter's own count (logs).
- `eggFlightTicks` (mechanics.ts): The egg lands on the first tick after its 100 + 5 * distance client cycles, so a
  flight of exactly 4 ticks (distance 4) lands on the 5th (footage).
- `isRunner`: only runners and healers have logged or documented rates, so fighters and rangers use the healers'

### src/sim/cannon/collector-level.ts

- `BAG_CAPACITIES`: from the wiki's Collection bag page. The largest logged empty at level 5 is 8, seen 3 times.
- `SURVIVAL_PERCENTS`: from the wiki, whose table starts at level 2. Its Mod Ash quote gives "At level 2 and below, it's
  25%". 66 of 78 eggs logged at level 5 survived.

### src/sim/cannon/converter.ts

- `CONVERTS_TO`: red to green comes from the wiki, and the logs only show the other two
- The converter shows animation 5753, then the dispensers' 5419 a tick later (7 of 7 logged).

### src/sim/cannon/egg-drops.ts

- `SHAPES`: every logged drop is one of these shapes, about a third of the time each (36, 34 and 33 of 103 clean drops)
- `EGG_LIFETIME_TICKS`: logged egg groups vanish exactly this long after the drop.
- `EGG_LIFETIME_TICKS`: A scene reload removes and re-adds eggs, so shorter logged lives are reloads
- `isBlocked`: eggs rarely land on a trap's tile, though players can walk there (8 of 5970 logged eggs on the east trap)

### src/sim/cannon/egg-pickup.ts

- `WRONG_EGG_DAMAGE`: a wrong egg's splat lands a tick after the pickup (logs)

### src/sim/cannon/egg-targets.ts

- `searchOrder`: the last penance to enter its zone comes first (61 of 65 logged pairs in one zone). Zones go in the
  same order as a runner's food search, east before north (player report). The 4 clean logged pairs in different zones
  fit, but none were northwest against southeast.

### src/sim/cannon/shoot.ts

- `FULL_NAMES`: Only explosive shows in logs

### src/sim/combat/arrows.ts

- `takeArrows`: Takes the attacker's arrows from their item machine, once, while the player holds none, with the stock
  animation (logs).

### src/sim/combat/attack-hits.ts

- `dealtDamage`: the wiki's level table gives +1 to +5 for levels 1 to 5, set by the attacker horn. The +5 on misses and
  specs at level 5 is a player report, and the same is assumed for lower levels.
- `land`: The npc may turn on the hitter (logs: 119 of 138 hits on idle fighters and rangers did).
- `correct`: A player whose turn comes before the scroller's on a call change tick still attacks under the old call
  (player report)

### src/sim/combat/attack-target.ts

- `attackAfterMove`: Logs show attacks on the step-in tick, after both steps of a run (e.g. an msb at 6 tiles from 8
  away).

### src/sim/combat/bounces.ts

- `bounceTargets`: a bounce takes the npc that entered its 8x8 zone last, east zones first and the higher index on a tie.
  This fits 94 of 99 logged choices, where a random pick gives 40. Two of the misses had a wall in the way, and one shot
  came before the scroller's turn spawned an npc. That east zones come before north ones is assumed to match red eggs.
- `killsFirst`: the second bounce never returned to a first target the shot killed while others were in reach (logs: 8 of
  8). With no others there was no second bounce (24 of 25).
- `reaches`: all 179 logged bounces had line of sight, and none crossed a wall in 5 shots beside one (2026-12-30)

### src/sim/combat/attack.ts

- `WRONG_STYLE_RECOIL`: a wrong-style attack splats the attacker for 2 a tick after it starts, before its hit lands
  (wiki, player report)
- `useSpec`: A spec only for demons, or one short of energy, fails with a message and a normal attack that costs no
  energy (logs).
- `delay`: the venator's arrow takes a tick from any distance in its range (logs: about 150 shots)
- `snapshot`: both arrows land on the tick of a normal shot's hit (log: one spec, from 1 tile)
- the first bounce lands with the hit, and the second a tick later (logs: 8 of 8)
- `darkBowRoll`: Descent of Darkness (wiki) raises the max hit by 30% and deals at least 5, even on a miss.
- `darkBowRoll`: When its arrows land is unlogged, so they keep a normal shot's delays.
- `burningBarrage`: the third hit lands a tick after the first two (logs: 18 of 18 specs whose target survived them)

### src/sim/combat/burning-claw-spec.test.ts

- the wiki's max hit 39 gives totals 29 to 68

### src/sim/combat/burning-claw-spec.ts

- `LANDED`: by the swing that lands first (OSRS Wiki): the total's range in quarters of the max hit, its split, and burn
  chance
- `burningClawSpecDamage`: Rolls Burning barrage, from the OSRS Wiki.
- `burningClawSpecDamage`: Where the wiki doesn't say, a hit shifted below 0 stays at 0, and a full miss's damage shows
  on the first hit (stand-ins).

### src/sim/combat/claw-spec.ts

- `clawSpecDamage`: Returns the damage of Slice and Dice's four hits, from the OSRS Wiki.
- `clawSpecDamage`: missed swings splat last (Scim.GG: 7 specs whose second swing landed first and 1 whose fourth did).
  In our logs 2 specs fit only that order, and none of 68 opened with a missed splat. The third swing landing first is
  assumed to follow it.

### src/sim/combat/gear.ts

- `DIZANA_ARROW_BONUSES`: Dizana's quiver's passive, which its max cape keeps, for arrows shot from the ammo slot (wiki)
- `GEAR`: from the OSRS Wiki's infoboxes, without prayer bonuses

### src/sim/combat/rolls.ts

- its accuracy is 10/7 of a normal shot's, which the wiki says Mod Ash confirmed

### src/sim/combat/special-attack.ts

- `regenerate`: Later specs don't restart the timer, which logs show in every wave with two specs.

### src/sim/combat/weapons.ts

- `WEAPONS`: from the OSRS Wiki

### src/sim/combat/wield.ts

- `wield`: It drops the player's attack target but keeps the path to it, so an attack clicked earlier in the tick only
  walks (log: attack then wield on one tick, twice).
- `toggleSpec`: It lights short of energy too (log).

### src/sim/commands/apply-command.ts

- the click alone interacts, even if the player clicks off before casting (def guide)
- `playZombieHand`: clears the destination as the stalls' emotes do (player report)
- `feelOrb`: once a tick, however often it's clicked (in-game test, 2026-12-30)

### src/sim/commands/command-rules.ts

- `dropsInteraction`: Drops the interaction the player is walking to but keeps the path, e.g. a horn call on the way to
  the dispenser leaves the take unclicked (player report)
- `remove`: taking gear off from the equipment tab keeps the interaction (in-game test, 2026-12-30)

### src/sim/commands/interactions.test.ts

- as in logs: an emote, a pickup clicked the next tick, and the food taken the tick after that

### src/sim/commands/interactions.ts

- `startInteraction`: Logs match this on 280 of 283 ticks.
- `landsBeforeClicks`: a walk or action clicked on the landing tick is lost (in-game test, 2026-12-23: 2 stocks, no step
  and no `local destination` line). 3 healer foods on 2026-11-29 also show no destination line. Older logs had it
  starting a tick later, but there the player clicked again.
- `stalledPickup`: a pickup after an emote stall from anywhere but beside the item doesn't walk on, as seen in game
  (player report)
- a hopper load lands the tick after arrival, as a pickup does (14 of 15 logged loads, the other from standing)
- `landsBeforeClicks`: the dispensers follow a player report of the same rule
- a pickup that waited out an emote stall lands from a tile beside the item, not diagonal to it, which defenders use to
  avoid stepping on food (player report)
- players can only shoot from 1 south of it, not from its open west and north sides (player report)

### src/sim/commands/player-turn.ts

- `EMOTE_IN_COMBAT`: the refusal of an emote in combat (logs). The commorb has its own message, and a pet rock's option
  does nothing without one (in-game test, 2026-12-24).
- `dismissOnly`: a walk with an interface queued only closes the open one (RuneLite logs, 2026-11-19)

### src/sim/commands/role-refusal.ts

- the message's wording is from memory and unchecked against the game
- `refusesRole`: only the defender can repair a trap (player report, 2027-01-01). The message for it is a stand-in.

### src/sim/commands/spells.ts

- `NPC_SPELLS`: Players cast them without runes to make an NPC the last one they interacted with, for red click lures
  (player report)

### src/sim/commands/trap-repair.test.ts

- as in logs of walk clicks spammed during a repair

### src/sim/game.ts

- `penanceDied`: Breaks the scroller's open interface and takes every player out of combat, as every penance death does
  (player report)

### src/sim/health/land-hits.ts

- `holdPoison`: 4 of 4 hits that came due with a chat box open landed the tick after it closed, whether a call change,
  Space, a walk or a ladder closed it. The next hit was 30 ticks after that. 111 hits with no box open came on time
  (RuneLite logs, 2026-11-29 to 2026-12-30). The [OSRS Docs](https://osrs-docs.com/docs/mechanics/timers/) list poison
  as a normal timer, which waits the same way.
- `holdPoison`: 12 hits due during a cannon shot and 1 during a trap repair landed 1 to 8 ticks late, once the player was
  free (same logs).
- `landPlayerHits`: hits wait for a stall, repair or cannon shot to end, since the player's queue doesn't run until then
  ([OSRS Docs](https://osrs-docs.com/docs/mechanics/queues/)). In logged shrinks, hits dealt meanwhile landed on the tick
  the shrink ended (RuneLite logs, 2026-12-23 to 2026-12-29).
- `landPlayerHits`: that poison breaks an interface opened on the tick it lands is assumed.

### src/sim/health/hurt-player.ts

- `hurtPlayer`: a hit joins the queue as it's dealt, and closes interfaces until it lands. A ranger's shot closed a note
  and its second on the tick it was fired (in-game test, 2026-12-24, and RuneLite logs). Divine potions skip the queue
  ([OSRS Docs](https://osrs-docs.com/docs/mechanics/queues/)).

### src/sim/health/penance-attacks.ts

- `STATS`: from the OSRS Wiki for waves 1-9, with wave 10 reusing wave 7's.
- `STATS`: Logged hits never beat these max hits
- `attackPlayer`: A fighter's hit shows on the tick it swings, and a ranger's arrow takes the bow's delay (logs).
- `attackPlayer`: Damage is capped at the player's hitpoints as the attack starts, the rule behind tick eating (wiki,
  player report)

### src/sim/health/player-health.ts

- `PLAYER_HITPOINTS`: Every player's hitpoints level, which each wave starts full at (logs).
- `REGEN_INTERVAL`: natural regen heals 1 every 100 ticks, on a timer each player brings into the wave (logs)
- `combat`: A penance attack's or wrong-style recoil's hit, which puts the player in combat (logs, player report).
- `leaveCombat`: Takes the player out of combat, as any penance death does in BA (player report)

### src/sim/health/poison.ts

- `HEALER_POISON`: a penance healer's spray poisons at this severity, which logs show as 2 damage for five hits, then 1
  for five
- `FIRST_HIT_DELAY`: logs put the first hit 31 ticks after the spray
- `poison`: A poison already running keeps its hit timer (logs).
- `hitOn`: a hit whose landing tick started a cannon shot landed as the shot ended, and the next one 26 ticks later (3 of
  3 in logs). After one held from an earlier tick, the next took the usual 30 (3 of 3).

### src/sim/items/bank-pin.ts

- `WRONG_PIN_STALLS`: the stall each wrong PIN in a row starts as the pad closes (player report, 2026-12-15).
- `DEFAULT_PRETYPED_WRONG_PINS`: The wrong PINs a main types before the wave unless set, so the next is the 3rd, the
  standard stall (player report)
- `openPinPad`: It doesn't hold the wave's checks (player report)
- `reopenPinPad`: the pad opened again on the last tick of a 2x and a 3x stall, 20 and 30 ticks after the PIN. The player
  walked on, or got the ladder's dialog, the tick after they closed it (logs, 2026-12-29)

### src/sim/items/book-of-egg.ts

- `PREACH_LINES`: The lines a Preach from the Book of Egg forces over the player's head, from the wiki.
- `LINE_TICKS`: stand-in, not logged: a line every 2 ticks from the Preach, as the wiki gives no timing

### src/sim/items/ground-items.ts

- `PRIVATE_TICKS`: how long a dropped item shows only to the player who dropped it, as in OSRS
- `seesItem`: the defender's dropped food never showed to teammates, minutes later (in-game test, 2026-12-24). The
  healer's food is assumed the same, and logs and other tradeable items keep the 100 ticks.

### src/sim/items/healer-actions.ts

- `checkPendingFood`: the call check comes before the arrive delay (player report), so food clicked at 29.4 that steps the
  healer player next to the healer at 30.0 lands at 30.6 and still counts. It did 4 of 4 times (in-game test, 2026-12-30).
- `checkPendingFood`: food clicked a tick later, landing at 31.2, was wrong 3 times in a row and then counted twice, as a
  PID change would do (same test). Food used without a step always took the new call that tick, 4 of 4 times (logs).

### src/sim/items/healing-vial.ts

- `DOSE_HEALS`: the wiki's Healing vial page.
- `HORNLESS_HEAL`: the wiki's Healing vial trivia: "Without a healer horn, the vial heals 10 hitpoints."
- `healWithVial`: messages, the refusal at full health and the poison cure are from an in-game test (2026-12-23). The 35
  at level 5 is a player report. The run energy it restores isn't tracked.
- `finishSpring`: 54 at level 5 and the poison cure are from an in-game test (2026-12-24), as is the lack of a cooldown.
  The other levels follow the wiki's "1+10%" to "5+50%", with a percent of maximum hitpoints assumed.
- Every level's horn has the same icon (cache items 10516-10520 and 10526-10530).

### src/sim/items/jogre-bones.test.ts

- `burnWhileRunning`: runs west along y = 36, claws 2 ticks before the tinderbox as in the footage
- `launcherOpensAt`: footage: a repair clicked at 24.0 from north of the trap reaches the west launcher at 35.4 and
  opens it at 36.6, or at 34.8 and 36.0 with claws at 28.8, the tinderbox at 30.0 and the launcher clicked again at 31.2

### src/sim/items/jogre-bones.ts

- `CLAWS_TIMER`: kebbit claws on vambraces set the skilling timer to 3 unless it is running (OSRS Wiki: Tick
  manipulation)
- `LIGHTS_AFTER`: footage: a tinderbox use 2 ticks after the claws lights the bones at once. Other ticks are unlogged.
- `burnBones`: The burn drops the interaction they walked to but keeps the path (footage).
- BaSim: never on two ticks in a row
- `tickBones`: A player who walked back onto the tile they stepped off steps off it again, but not onto the tile of the
  first step (BaSim).

### src/sim/items/nuffs-certificate.ts

- `NuffsInterface`: Both only show, so they never touch the scroller's interfaces (player report)
- `BACK_DELAY`: the back opens a tick after the Study (player report)

### src/sim/items/pet-rock.ts

- `ROCK_LINES`: The lines Fetch and Stay show (wiki).
- `OPTION_MESSAGES`: stand-in messages for the options that don't stall, from the wiki
- `OPTION_STALLS`: the stalls the options start: Stroke at once, Fetch and Stay once their line is continued (player
  report)

### src/sim/items/potions.ts

- `DIVINE_DAMAGE`: a divine potion deals this much on each dose, and refuses a player who wouldn't survive it (wiki)
- `POTION_DELAY`: potions share a timer apart from food's, and don't delay attacks (wiki)
- Divine potions show graphic 560 over the drink, 829 (logs).
- `DIVINE_TICKS`: How long a divine potion holds its boost, after which the levels return to normal (wiki: 5 minutes).

### src/sim/items/stall-items.ts

- `STALL_MESSAGES`: messages as a stall starts and ends (logs, 2026-12-15)
- `NO_DIARY_EMOTE_ROOM`: stand-in text, not logged
- `NOTHING_TO_SCAN`: the commorb's message once its Scan's stall ends (player report)

### src/sim/map/arenas.ts

- `WAVES_ONE_TO_NINE`: collision dumps from the game, logged by a RuneLite debug plugin

### src/sim/map/line-of-sight.ts

- `npcCanSee`: The sight line runs from the player to the NPC, as in BaSim's healer check, and walls make the two
  directions differ.

### src/sim/map/scenery.ts

- `operatedFrom`: the tiles of the horn of glory and the ladder (player report, 2026-12-29)

### src/sim/penance/combat-npcs/burns.ts

- `DURATION`: a burn deals 10 damage over 40 ticks and up to 5 stack (OSRS Wiki). Both burns logged to their end dealt 1
  on their first tick and every 4 after it, 10 times (2026-12-30).
- `Burns`: all of an NPC's burns land as one splat every 4 ticks, from the tick the first starts (OSRS Wiki; log,
  2026-12-30: 1 on the spec's landing tick, then 2 every 4 ticks)
- `start`: one that starts on a beat misses it, which fits the wiki's 10, 19, 20 or 29 burn damage from a spec
- burn kills take effect a tick later (log, 2026-12-30: one kill, on an NPC that stood still)

### src/sim/penance/combat-npcs/combat-ai.ts

- `RETARGET_INTERVAL`: logged holds on one target peak at exactly 10 ticks.
- `RANGER_RANGE`: logged rangers stand at distance 6 or less and walk from 7
- `canAttack`: a ranger only shoots a player in sight by the healers' rule. All 1,561 logged shots fit, 5 of them blocked
  in the other direction. The 10 at a player on a cannon platform came from the south (player report, logs).
- `pickTarget`: Picks a player in sight by the healers' rule, which logged picks without a hit fit (195 of 197,
  2026-12-09).
- `pickTarget`: with nobody in sight it keeps its target (logs, 2026-12-26: two rangers kept theirs through a pick with
  nobody within 15 tiles)
- idle walks roll like the healers' (logs, 2026-12-16: 0.149 of fighter and 0.122 of ranger idle ticks)
- logs show attacks on the step-in tick (fighters 132 of 135 from distance 2, rangers 19 of 23 from 7)
- `fight`: a fighter on its target's tile steps off without attacking until the next tick, with an attack ready (logs,
  2026-12-30: 11 of 11, where 14 of 16 walk-ins attacked at once)
- `fight`: rangers do the same. None of 1,860 logged shots came from the target's own tile, and 4 of 5 stacked rangers
  stepped off. The fifth stood beside a wall and stepped off a tick later.
- `fight`: a blocked side keeps them there that tick (logs: 22 of 22 moved with all four sides open, 10 of 12 with one
  blocked, 3 of 6 with two)
- `approach`: a fighter diagonal to its target steps east or west, or stays put if that tile is blocked (player
  report, RuneLite logs, 2026-12-30).
  Logs fit: 115 stepped that way and 51 stayed, all with the tile blocked by a wall or a player. None stepped north or
  south.

### src/sim/penance/combat-npcs/combat-npc.ts

- `COMBAT_LEVELS`: Wave 10 reuses wave 7's, as action logs show
- `retaliate`: Turns an idle npc on the player whose hit just landed (logs: 57 of 59 on 2026-12-17).
- `retaliate`: Logs don't show a rule for npcs that already have a target, so they keep it.
- `FLINCH_TICKS`: half the attack speed (wiki: Flinching). None of 108 idle npcs turned by a hit attacked sooner, and 49 of
  55 rangers in range attacked on that tick. After a normal pick, rangers in range attacked at once (20 of 22).
  Hits on npcs with a target didn't delay them.
- `regenerate`: 1 hitpoint every 100 ticks, first 101 after the spawn. 16 of 18 logged health bars fit, and 11 without it.
  That a blue egg pushes it back, as for healers, is assumed.

### src/sim/penance/combat-npcs/combat-npcs.ts

- `NAMES`: fighters and rangers start their death animations as healers do, since their moves aren't logged yet
- `living`: Players can't attack one whose death hasn't taken effect yet (logs 2026-11-29: no attack on the kill tick or
  the next).

### src/sim/penance/healers/healer-ai.ts

- `pursue`: a healer on its target's tile steps off without spraying (logs, 2026-11-29 to 12-30: 30 of 30, 19 from
  players and 11 from runners, where 789 of 793 walk-ins sprayed at once). Most sprayed a tick later.

### src/sim/penance/healers/healer.ts

- a 6s healer regenerates at 66.6s (comprehensive defender guide, BaSim)
- `barHitpoints`: Logs put the bar's 30 steps at 1 + 29 * hitpoints / max.

### src/sim/penance/facing.ts

- `turn`: Healers, fighters and rangers face their target, and players guess the target from that angle (player report).
  Facing the last step without a target, and south at the spawn, are stand-ins

### src/sim/penance/npc-death.ts

- `DEATH_ANIMATION_TICKS`: The ticks an NPC's death animation plays before it despawns (logs: 290 of 292 healers, 272 of
  273 runners).
- `STILL_TICKS`: healer logs: 205 of 206 killed by a poison tick start the animation once they've stood still this long
- `deathTick`: Logs (2026-11-29, NPCs standing still): 22/22 a tick later, 7/7 and 4/4 at once.

### src/sim/penance/npc-indices.ts

- `NpcIndices`: all npcs in the world share one counter, which rises by about 17 a tick (143 logged waves). Counting only
  the wave's penance keeps the same order.
- `NpcIndices`: a spawn check's runner comes first, then its fighter, ranger and healer (logs: 533 of 533)
- `LAST_INDEX`, `FIRST_AFTER_OVERFLOW`: logged indices run from 33314 to 65533, and the counter started over during 7 of
  143 waves. The exact limits are assumed.
- `byIndex`: later runners with a lower index act first, which can cause unusual crashes (player report, 2027-01-01)

### src/sim/penance/penance-turns.ts

- `tickPenance`: runners and healers act in index order (logs). That fighters and rangers share it is assumed.

### src/sim/penance/red-click-hold.ts

- `heldByRedClick`: Returns whether the NPC can't path this tick: a player who last cast at it stands under it while red
  clicking (the def guide's "Red clicks"). Mod Kieren described the same rule on Reddit in October 2022: an NPC stands
  still while its target tries to interact with anything, if it's the last NPC they interacted with.
- `heldByRedClick`: fighters follow it too (logs: 2 of 2 with two fighters on the player's tile, where only the last one
  attacked stayed). One player had arrived, with an egg pickup still pending. Rangers are assumed to match.
- `castAtAfter`: Casts and attacks set it; feeding or using an item on another NPC clears it (player report)

### src/sim/penance/roam.ts

- `ROAM_RADIUS`: confirmed by another player's data (player report, 2026-12-16).
- `ROAM_RADIUS`: Our logs only rule out 30 and below

### src/sim/penance/runners/crash-timing.test.ts

- `Removal`: The crash tables from the comprehensive defender guide ("Eating and crashes"), by how the food disappeared
  and when, converted to the runner's timers

### src/sim/penance/runners/eat-prediction.ts

- `CRASH_TICKS`: from the comprehensive defender guide's crash tables

### src/sim/penance/runners/runner-ai.ts

- `advanceHunt`: the hunt timer pauses while no player renders the runner, and the core timer runs on (player report,
  2026-12-16)
- `dieFromEggs`: the kill counts a tick after the hit (logs: 3 of 3), even if the runner was walking: Red 2 and Red 3 end
  on the 36.0 and 42.0 checks with no forcing (player report). The animation waits for 3 ticks of standing still, on 9
  of 9 walking runners. None of 28 logged runners that eggs killed said "Urghhh!".
- `idle`: a dying runner keeps its timers going without acting, which shows once a blue makes it a zombie (footage)

### src/sim/penance/runners/runner-movement.ts

- `caveApproach`: the cave paths along the south wall, from BaSim

### src/sim/penance/runners/runner-timers.ts

- `RunnerTimers`: the core timer, Npc Int and hunt timer come from a runner timer chart shared by players, which agrees
  with the comprehensive defender guide on when runners look for food

### src/sim/penance/runners/runner.ts

- `actsBeforeDeath`: 14 of 15 logged runners that one egg or green poison killed while standing still died a tick later.
  All 9 walking ones took a step on the tick of the kill, and none after it. All 3 with a 0 after the kill died at once.
- `actsBeforeDeath`: two reds together aren't overkill. On W3 Earlies, reds clicked at 30.0 land together and the runner
  steps to (36,43) to die (footage).
- `regenerate`: 1 hitpoint every 100 ticks, from a tick after the spawn as for fighters. A runner hit for 3 took another 3
  289 ticks later and showed 2 of 5 left, and one hit for 3 died to a 3 after 16 ticks with its regen between (logs,
  2026-12-30). Blue eggs delaying it is assumed from the other penance.
- `animatesOn`: The tick its death animation starts, which logs put 2 ticks before it despawns.
- `blueSetback`: Returns the ticks a blue egg sets the runner's timers back: 1 while dying, then 1 or 2 on the first or
  second tick of its death animation (comprehensive defender guide, BaSim).
- `heal`: Heals to full, as a healer's spray does (player report)

### src/sim/player/pid.ts

- `MIN_TICKS_PER_PID`: the wiki's range for each player, which logs haven't checked in BA

### src/sim/player/held-walk.ts

- `HOLD_CYCLES`: the lengths of the sequences without movement blending (cache): shrink 6525, hopper load 832, vial fill
  5400, vial use 3032 and spring drink 5407

### src/sim/player/reach.ts

- `canReach`: Logs show this holds when the actor steps away on the landing tick.

### src/sim/timings.ts

- `REPAIR_TICKS`: some are still unconfirmed guesses, pending in-game logs
- `REPAIR_TICKS`: while a trap is being repaired, clicks are dropped, as seen in game

### src/sim/player/interfaces.ts

- `interfaceHoldsAction`: pickups wait for the interface to close (player report, 2026-12-29). A main beside a ladder
  they'd clicked only got its menu a tick after they closed the PIN pad, 12 ticks later (RuneLite logs, 2026-12-29).
  The action lands on the tick the close takes effect, a tick after the click (player report, 2026-12-29).
  That attacks wait too is assumed. None started in the 27 ticks a main's logs show an interface already up.
- `breakInterfaces`, `runTeammateQueue`: teammates see prayer boxes too (player report, 2026-12-29). What closes theirs
  is assumed to match the scroller's.

### src/sim/player/standstill.ts

- `standsStill`: most shrinks and Studies clicked mid-walk with nothing due never paused, with or without Space. A pause
  started on the tick of a poisoning, a tick before a call change (2 shrinks), or with a ranger's arrow in flight (one from
  the tick it was fired). It ended on the last frozen tick, even with Space held. A Study walked on through a spawn check
  (logs, 2026-12-26 and 2026-12-29).
- Not modeled: 2 shrinks, a Study and a 2x wrong PIN paused with nothing found due until their interface closed. Others
  walked on with theirs open.

### src/sim/wave/chat.ts

- `chat`: One message a tick is the sim's own limit, to keep players realistic. The game lets several
  through on the same tick. It allows a burst of about 4, then blocks all but one every 5 ticks (RuneLite logs of
  friends chat, 2026-12-28). No built-in script types that fast, so the sim leaves that limit out.

### src/sim/wave/food-calls.ts

- `heldBy`: first call food clicked at 30.6, which drops at 31.2, can still count for the first call depending on PID
  (player report). Runners took it as good food 7 of 9 times over one wave (in-game test, 2026-12-30). Food of the new
  call was good a tick later, 2 of 2 times (RuneLite logs, 2026-12-06).
- `heldBy`: that the old call holds for a defender whose turn comes before the scroller's is an assumption, as other
  actions work that way. Logs don't show PIDs.

### src/sim/wave/horn-calls.ts

- `HornCalls`: A change blanks them all (logs show "- - -" until the partner calls).
- `SPOKEN`: what a call says in public chat after the partner's role, from logs

### src/sim/wave/prayers.ts

- `PRAYERS`: The prayer tab's prayers in its order (enum 4956 sorted by level), with every prayer unlocked.

### src/sim/wave/schedule.ts

- `advance`: a free scroller's interfaces close at 30.0 for the call change at 30.6, and a held change closes one like a
  melee hit (player report, 2026-12-30). A prayer clicked during a shrink over the call change shows once it ends (player
  report, 2026-11-27).
- `opensShrinkBox`: the box opened and closed on the same tick after call changes, hits and poison held by the stall
  (RuneLite logs, 2026-12-23 to 2026-12-29).

### src/sim/wave/scroller-interfaces.test.ts

- `Step`: a tick's clicks and events in order, after which the scroller's queue runs (RuneLite logs, 2026-11-19)
- `drain`: closes one interface a tick until none is left, as the logged Escape drains did

### src/sim/wave/scroller-interfaces.ts

- `ScrollerInterfaces`: notes, prayers, hits, penance deaths and call changes share one queue (player report,
  2026-12-30). Its rules are the [OSRS Docs](https://osrs-docs.com/docs/mechanics/queues/)' for the player queue, where a
  note's second is a normal script and damage is a strong one. `logged-queues.test.ts` replays RuneLite logs from
  2026-12-23 and 2026-12-24 that match them, with every interface that opened and closed.
- `queueBreak`: that cannon events, penance deaths and a healer's spray are strong scripts too is a fit to the same logs.
- `clickPrayer`: every prayer clicked in a stall opened a box at its end, and the last stayed up (RuneLite logs,
  2026-12-23). That makes them strong.
- `openShrinkBox`: opened 3 ticks after the drink took effect and stayed until a click or Space. One left open from +9 to
  +19 of a wave held the first spawns until the tick it closed (RuneLite logs, 2026-12-29).
- `queueBreak`: penance that died to a poison tick closed the main's interface on the tick of the last splat 5 of 5
  times, 2 of them with a note read on that tick. After a killing hit from a food or egg, it closed a tick later 3 of 3
  times, as `deathTick` expects (RuneLite logs, 2026-12-23 and 2026-12-30).

### src/sim/wave/stalls.test.ts

- `firstWalkingTick`: a max cape clicked on tick 1 drops clicks on ticks 2 to 9 (player report, logs 2026-11-27)

### src/sim/wave/stalls.ts

- `freezeTicks`: It's a tick past the wave's stall, when the events it held run, so the scroller can't hold them again
  (logs, 2026-11-27).
- `COMBAT_BLOCK_TICKS`: a cape was refused through +15 after the last penance hit, 0s included, and worked on +16,
  twice. The commorb was refused at +1 to +6 and worked at +9, a stroke did nothing at +4 to +7 and worked from +8
  (in-game test, 2026-12-24). The Uri emote was refused through +15 and worked on +16 (2026-12-26).
- `keepsDestination`: the shrink, Nuff's, mind shield and wrong PINs keep it and the commorb clears it, 4 of 4 (logs,
  2026-12-26 and 2026-12-29). A ladder clicked before a 3x wrong PIN still opened its dialog once the stall was over and the
  pad closed.
- `applyStall`: a cape clicked while moving starts its animation a tick after the click (in-game test, 2026-12-24)

### src/sim/waves.ts

- `RUNNERS`: from the OSRS Wiki's wave information table (initial spawns + reserves)
- `HEALERS`: from the OSRS Wiki's wave information table, whose hitpoints match the damage logged on killed healers
- `defence`: The defence level, from the OSRS Wiki.
- `FIGHTERS`: from the OSRS Wiki's wave information table and the attacker doc, which agree

### Green and food poison timers

These rules are in `green-poison.ts` and `healer.ts`.

- One green on a clean healer never hits again (10 healers, 14 checks), and a second one starts 30-tick hits (3
  healers). 5 hits follow the landing (in-game test, 2026-12-23).
- A target's death starts a 5-tick beat, 5 ticks after the healer drops it (in-game test, 2026-12-23). Footage fits too:
  green landed on 322.8, the healer's runner died on 333.0, and 1s followed from 337.8 every 5 ticks.
- A later green keeps the timer (one healer with four greens), and one after a timed hit restarts it (logs, 2026-12-26:
  a ranger and a fighter). A food doesn't delay the green timer (in-game test, 2026-12-24).
- A second green on a runner follows the healers' rule. With no timed hit since the last landing it kept the beat in all
  4 cases, and after one it restarted it in both.
- A runner that loses its food target is cured, its own meal included (in-game test, 3 crashes). A 1 can still land the
  tick after it eats.
- An alternative reading is that a crash resets the timers to their spawn state, with a separate 30-tick check. Both fit
  the logs so far.
- Open: a food 30 or more ticks after a green, with no lost target, off the 5-tick beat. It would tell the two apart.

### Eggs and attacks

- `attack.ts` `correct`: the call on the tick the arrow is fired counts, not when it lands. PID decides on a change tick
  (player report).
- `spell-cast.ts` `inRange`: a cast at an NPC under the player makes them step to an adjacent tile first (player
  report).
- A blue on a dying fighter or ranger does nothing (player report, tried many times).
- A blue on an escaping runner can't be tested: the cave row is 20 tiles from the launchers, and their range is 15.
- `runner.ts` `takeBlue`: a blued runner with no food target walks to the launcher after the stun (8 of 14 blues; the
  rest had a target and kept it).
- A blue on a runner's death tick or the tick after makes a zombie, and one on the despawn tick doesn't.
- `cannon.ts` `landRed`: with two reds landing together, the one after the kill hits for 0, on the target and on the npc
  beside it (twice).
- A level 1 attacker's ranged hits always deal at least 1 (player report).
- `converter.ts`: the refusal's text is from an in-game test.
- `player.ts` `toggleRun`: the run orb changes the speed in the middle of a ctrl-clicked path (in-game test).

### Fighter and ranger targets

These are in-game tests of `combat-ai.ts` from 2026-12-24.

- Untouched for 4.7 minutes, 4 fighters and rangers changed targets only on multiples of 10 ticks from their spawns,
  about half of the time with 2 players in sight. With 1 player in sight, they kept that player on every pick.
- 7 hits on npcs with a target on someone else turned none of them before their next pick. 10 idle ones turned on the
  hitter on the hit's tick.
- With nobody in sight, ones without a target wander like a healer with nothing to target (player report).

### Stalls

- `isCapeStall` in `stallTicks`: a cape clicked the tick after a step starts its animation a tick late (4 of 4). Shrink,
  Scan, Nuff's, the mind shield and Uri clicked the same way aren't held longer (logs, 2026-12-26).
- `uri-emote`: 12 ticks, moving and standing (logs, 2026-12-26).

### Other formats

- `ground-detail.ts`: tutorial scene dumps with RuneLite's Low Detail off, cut to what the low detail dumps lack. The
  counts match the game cache's placements. Floors are the same in both modes, and the arenas have no textures.
- `ba-tiles.ts`: the format of github.com/96jonesa/ba-tiles at 35c404e (`TileExport`, `BATilesBackup`), checked by
  running those classes on exports in both directions, with presets and a backup.

## Strategies

Tiles, routes and click times in the preset scripts come from strat rules and recordings unless an entry says otherwise.
Many tiles only make sense with the reason in their comment, e.g. staying out of the healer spawn's sight. Compare runs
with `tools/preset-baseline.ts` before and after a change. This list covers rules with a measurement or a reason that
the code doesn't show.

### Several files

- `src/ba-sim/mechanics.ts`: game facts live there, not in strategy scripts, and the sim reads the same values.
- `stray-runner.ts` `diesAtTrap`: in 400 seeds without shots at runners, 218 of the 288 runners that would've been shot
  died by 90.0 anyway. Within 5 tiles of the trap, 151 of 155 did. After eating elsewhere, a runner takes about 10 s to
  reach the trap.
- `wave-end.ts` `redReady`: a main who capes on the tick after a load locks that red out for the stall.
- `w9-standard-healer.ts` `RP_REACH`: handing over to the spam near the cannon instead cost 5% of the 87.0 ends.
- `split-healers.ts`: players can't tell stacked healers apart, so the defender splits them (strat rule). Either leave
  from around (43,29) as the first follower can reach the cubby (42,31), which pins the rest on (43,33), or stand on
  (42,33), which pins them on (43,34) or (43,32).
- `split-healers.ts` `COST`: a healer in the cubby misses the reds' splash, so only unimportant ones should go there.
  The cost of being sprayed is the highest: at 4, the plan split pairs by letting one spray the defender.
- `x-healer-last-foods.ts` `fromLauncher`: uses the launcher's real distance, since (43,33) and (42,31) tied without it
  and the code's foods went to the healer the reds hit. Over 800 seeds this saved about 0.1 s.
- `relure-apart.ts`: to split the 30s and 36s, leave (47,34) at the right time. Step out to (46,34) to let an
  unimportant healer spray the defender, never the 30s or 36s. Stacks of 3 or more hide them (strat rule).
- `relure-apart.ts` `shedUntil`, `FOODS`, `DIES_WITHIN`: healers shed later or short of food pick the main by the
  cannon, which cost 0.2 s on average.
- `split-plan.ts` `SOUTH_FIRST`: going straight to the ramp alone sent 50% more rps north of the cannon.

### src/ba-sim/presets/w9-blue/bad-blue-healer.ts

- `aimForSoonestEnd`: Sets the spam's goal to the soonest end the spam can make from 84.0, so no healer takes foods for
  an end the others can't make (strat rule: 87.0 is more likely than 84.0 after a 4 click restock).

### src/ba-sim/presets/w9-blue/bad-blue.ts

- `BAD_HEALER_HP`: Fit to 40 sims: it flags 14 of the 17 waves that end past 94.0, and 3 that end by 93.0.

### src/ba-sim/presets/w9-blue/blue-codes.ts

- `spamStaysPut`: Whether the spam feeds a healer beside the player before walking to one first in its order, which
  helps the 2x's 75.0 with healers staggered over three lure tiles, but not the 1x's timed spam rps (sweeps).

### src/ba-sim/presets/w9-blue/eighth-spawn.ts

- `MOST_FOODS`: 2 extra foods on the 18s bring a 66.0 spawn most of the time

### src/ba-sim/tiles.ts

- `EAST_TRAP`: in game coordinates from the plugin logs
- `FIGHTER_SPAWN`: Where fighters and rangers spawn (75 of 76 and 36 of 43 logged spawns).
- `NORTH_OF_TRAP`: tiles strats use on waves 1-9, many of them named in the comprehensive defender guide

### src/ba-sim/utils/attacker/bow-reach.ts

- `CLICK_AHEAD`: gives a ranger click at 7.8 on the run-up (strat rule, 2026-12-25)

### src/ba-sim/utils/attacker/first-tag.ts

- The same spawn's npc of the other kind is left alone while the tagged one isn't hit yet, until the tag has had time to
  land or while it's about to come in range, so the shot isn't spent on it first (strat rule, W10's 6s at 9.0).

### src/ba-sim/utils/attacker/off-limits.ts

- `AttackSpots`: Of the spots a walk reaches soonest, the westmost goes first, so attackers stay as far west as they can
  (strat rule, W10).

### src/ba-sim/utils/attacker/potions.ts

- `BOTH_POTIONS`: ranging before super combat (strat rule, 2026-12-24). The W2 Earlies main skips ranging since it only
  melees, and W1 skips super combat since the claw specs always kill (strat rule).
- `FIRST_DOSE_AFTER`: move for a tick or two before the first dose (strat rule, 2026-12-24)

### src/ba-sim/utils/attacker/safety-spec.ts

- `SafetySpec`: A claw spec on a 6s spawn the player's first hit on was very low, so it dies in time for the 18s spawn
  (strat rule, W2).

### src/ba-sim/utils/attacker/spawn-sight.ts

- `inSightAtSpawnChecks`: attackers never stand in range of fresh healer spawns at their spawn times (strat rule,
  2026-12-25)
- `SPAWN_SIGHT_FROM_WAVE`: wave 1's healers need only 1 food (strat rule, 2026-12-25)
- `inSpawnSight`: Holds for the tiles the healer spawn sees while healers are still to spawn, since a fresh healer picks
  a target among the players its spawn sees (strat rule, W10 2a).
- `inSpawnSight`: In the first call, a tile is allowed while the player can still run out of the sight before the next
  spawn picks, since those spawns come on time.
- `inSpawnSightBefore`: Returns an `OffLimits` for the healer spawn's sight before the time, e.g. 30.0 for the first
  call (strat rule, W10 main).

### src/ba-sim/utils/attacker/spec-lures.ts

- `SpecLures`: Guesses only when the call changes before the tag, since the main knows the call at 36.0 (strat rule,
  2026-12-26).

### src/ba-sim/utils/attacker/west-fight.ts

- `sixRangerFirst`: both attackers tag the 6s ranger first, then a fighter that roams east; the 2a goes on with the
  ranger spawns (strat rule, 2026-12-25)
- `tagBeforeDarkBow`: Whether a 3rd age bow shot tags the last spawn before the dark bow (strat rule, wave 8's 48s
  ranger).

### src/ba-sim/utils/calls/unheard-calls.ts

- `poisonToFeed`: guesses only with food held, since a restock needs the call (strat rule, 2026-12-25)

### src/ba-sim/utils/cannon/leftover-penance.ts

- `WORTH_EGGS_TICKS`: With an egg's flight, eggs only help against penance that lives longer (measured).

### src/ba-sim/utils/defender/east-start.ts

- `eastStart`: waves 5+ east starts without a 6s lure drop safety food on (43,29) and hide in the cubby (42,31), which
  isn't strictly needed but renders fresh healers out of their sight (strat rule, 2026-12-26)

### src/ba-sim/utils/defender/east-trap.ts

- `NORTH_OF_CANNON`: north of the cannon, on the row where an ss s crash stops the second runner, until its roll west
  (strat rule, as on wave 5)
- `blockWestCrash`: With `spareThird`, a second runner that crashed elsewhere leaves the defender to walk on north of
  the third runner's path, since bumping the third can crash the second again (strat rule, W9).

### src/ba-sim/utils/defender/trap-crash.ts

- `STACK_MULTI`: when the rest of a stack multis or soft crashes if its lowest id runner dies eating (defender guide)
- `TAKE_CLICK`: when the take goes out, so it lands on a soft crash once the crashed runners went for the food
  (recording)
- `distractionTile`: distraction food can go almost anywhere off the trap, so it moves east of a runner that's already
  on its tile, which would eat it (strat rule, 2026-12-31). About 1 in 1,400 W9 Standard waves.
- `RESTOCK_CLICK`: when the restock and repair go out, before the runners' next search (recording)

### src/ba-sim/utils/defender/west-start.ts

- `westStart`: Plays the W5 west start, which needs no collector lure and kills a runner by 30.0 on every perm.

### src/ba-sim/utils/healer/natural-ends.ts

- `endsLate`: None of 27 such b1 waves in 400 ended by 75.0.

### src/ba-sim/utils/healer/reg-healer.ts

- `spacedSix`: Whether the 6s's second food waits until its 1(33) food can still kill it between the 36.0 and 48.0
  checks, after a first food at 11.4 not before 17.4 (strat rule: 2(21) on wave 10).

### src/ba-sim/utils/healer/restocking.ts

- `takeOnCallChange`: Takes the new call `takes` times and stocks up, which leaves a few of each food in case it changes
  again (strat rule, e.g. a "4x left click restock").

### src/ba-sim/utils/movement/moving.ts

- `guardedRunners`: It still has to die by the end check, but guarding its way kept the player off healers that went to
  heal it by the trap (strat rule, W3 blue).

### src/ba-sim/utils/penance/target-suspects.ts

- `suspect`: The target is ambiguous if several players line up, or if a wandering npc happens to face one. Moving a
  little settles it, since only an npc on the player turns with them (player report)
- `FACING_ERROR`: a stand-in for how well a player judges an angle

### src/ba-sim/utils/wave-end/wave-end.ts

- `PRAYERS_PER_TICK`: how many prayers a main clicks a tick (logs)
- `DYING_TICKS`: A dying fighter or ranger counts dead within this: its death animation starts once it has stood still 3
  ticks, and it counts 2 ticks in (logs, 2026-11-08)
- `deathTickClicks`: Escape can't reach seconds still queued behind a stall, which the orb clears (recording: Feel on
  the cape stall's last tick ended on 75.0).
- `BAR_STEPS`: the health bar's steps, which logs put at 1 + 29 * hitpoints / max

### src/scripting/calls/escape-calls.ts

- `ESCAPE_ROW`: every runner this far south escaped (7 of 7 in 2,400 waves), and the defender rarely has the cave itself
  in view

### src/scripting/calls/needed-calls.ts

- `LATE_CALLS_FROM`: most roles need no call past the 60.6 change, and no preset's collector took a 60.6 egg except for
  leftovers (strat rule, 2026-12-25)

### src/strategies/w10/w10-x-69s-healer.ts

- a later restock rarely makes 69.0 but mostly 72.0, so the main takes a longer cape (300 seeds)

### src/strategies/w3/w3-eggless-def.ts

- `RESERVE_BLOCKS`: the 24s and 30s runners are blocked from the west side on these ticks

### src/strategies/w3/w3-eggless-healer.ts

- `WAVE_END`: the latest end the strat allows

### src/strategies/w5/w5-54s-def.ts

- `WEST_REPAIR`: a runner that eats during a later repair spends its charge before the repair fills the trap (strat
  rule, west start)

### src/strategies/w6/w6-57s-def.ts

- Fails about 1 in 300 waves, when four of runners 2 to 6 go west.

### src/strategies/w6/w6-60s-healer.ts

- `onBlockBy`: the rps leave little time, and the 42s's first food can land 2 ticks later (sweep)

### src/strategies/w7/w7-reg-healer.ts

- `OFF_THE_SPAWN`: A healer spawning beside the player sprays them at once, and a 48s then has no runner in range to
  relure from: from here it stayed on the defender in 69 of 100 seeds (60 from beside the spawn).

### src/strategies/w7/w7-reg-main.ts

- It capes even after a late spawn call, since skipping the cape then ended waves later (69 vs 71% by 81.0 over 200
  seeds).
- `capeFor`: A cooking cape after "81+" too, or the achievement cape after a late spawn, ended fewer waves by 78.0 or
  81.0 over 200 seeds.

### src/strategies/w7/w7-x-coll.ts

- `REDS_WANTED`: 5 reds fill the hopper, which isn't loaded again (strat rule), and taking 7 did better than 5 (200
  seeds)

### src/strategies/w7/w7-x-healer.ts

- `LATE_FORTY_TWO`: a 42s first fed this late gets no more foods before the 48s (strat rule); 46.8 cost most 63.6 ends
  (200 seeds)
- `callLateRestock`: a late restock rarely leaves an on-time end (2x code, 400 seeds: 58% by 66.0 leaving on 39.0, 27%
  on 39.6, none later), so the main picks a longer cape for the reds (strat rule)
- `WEST_RP_END`: with a 24s lured out west, feeding the reserves first and calling "72+" did best (16 such waves in 600
  seeds: mean 81.0, 81.8 with "69+", 87.7 chasing the 24s first)
- `playXSevenReserves`: leaving the 54s early for a healer that wandered off (1500 seeds: 40 waves, mean 70.31, 70.35 if
  only for the 48s)

### src/strategies/w7/w7-x-main.ts

- `FED_FORTY_TWO`: 2 of the 3x code's 3 foods on the 42s did better than 3 as the cue to wait for the 54s (200 seeds,
  mean 70.46 vs 70.75)
- `FORTY_TWO_FOODS_KNOWN`: the healer player's 42s steps end on 47.4, and its foods by 50.4 were its foods at 53.4 on
  all but 1 of 200 seeds
- `ROAMING_LATE`: 69.0 beat 72.0 and 75.0 by 72.0 in the 2x code, and lost little after (200 seeds)
- `redsKill`: The runners die to the defender's multikill, by 62.4 on all but 5 of 200 seeds, which the main can't see
  coming.
- `redsKill`: Counting fewer of the 3 shooters makes up for the guess's misses: 2 in the 3x code and 3 in the 2x code
  did best (200 seeds).
- `roamingOnHealer`: One that keeps walking near the pinning tiles still dies on time more often than not (strat rule,
  200 seeds).
- `cautious`: Returns whether the 3x code's wave already looks to miss 63.6 at the 54.0 click, so the main waits for the
  54s's target as in the 2x code (strat rule): a 48s walking about on or bouncing off the healer player, or a 42s with 1
  food or fewer by 50.4, which never ended on 63.6 (200 seeds).

### src/strategies/w8/w8-no-x-healer.ts

- `WEST_END`: a 36s out west gets the fewest foods that kill it by 81.0, and the 60s gets the rest (strat rule). Rare, so
  the mean over 3100 seeds doesn't move.
- `THIRTY_WAIT`: wait on (44,43), click a guess at 30.6 and the other food right after a wrong one, so the 30s's poison
  lands before 33.0; not for a sh or Nuff's (strat rule, 2026-12-25)

### src/strategies/w8/w8-x-def.ts

- `dropsRelureFood`: Whether the defender drops the relure food in the cubby: not when no south runner comes into the
  central chunk, about 10.5% of perms

### src/strategies/w8/w8-x-healer.ts

- `meetsTwentyFour`: The 2x code's 1 or 2 foods are better at the spawn (200 seeds).

### src/strategies/w8/w8-x-main.ts

- `SOUTH_OF_STALL`: 69.0 is the target, so a stall shouldn't end before 68.4 (strat rule, 2026-12-28). None of 400 waves
  with a stall to 67.8 ended before 69.0.
- `lateEnd`: only the healer's call picks the cooking cape, since the strat goes for 69.0 (strat rule, 2026-12-28).
  Without it, 1 to 13% of the called waves ended by 69.6 and they ended later on average (600 seeds in each code). After
  a 2a's "rp me", 20 to 24% still did. Cooking when healers looked too healthy also cost 69.6 ends.
- `LATEST_STEP`: stepping on 60.0 capes on 60.6, too late for the call. 13 of 3,200 waves, all ended sooner with 59.4.

### src/strategies/w9/w9-blue-def.ts

- Fails to kill every runner by 75.0 in about 1 in 700 waves, all when 5 or more runners go west.
- `finishRunners`: feeds runners the plan left alive, once none is dying (no infinite waves, strat rule)

### src/strategies/w9/w9-standard-def.ts

- `SPRAY_WAIT`: hold (39,43) until the 18s sprays the defender, or it chases them to the logs (strat rule, 2026-12-25).
  Waiting when it sprays next tick anyway was 1 s worse (800 seeds).
- `AROUND_FOLLOWERS`: with healers relured at the logs, (26,45) then about (31,37), then straight east, so they spray by
  the trap; the route can vary (strat rule, 2026-12-25). Only for a 12s short of 8 foods or the 18s: with any follower
  it was slower.
- `KEPT_FOOD`: all but 4 of the second call's food goes on the trap before the one-kill; the last 4 (over bad food if
  the 48s runner doesn't go west) go down in one tick (strat rule, 2026-12-25)
- `LATEST_DISTRACTION_STEP_OFF`: later than this, the distraction costs the 60.0 multi, so the last food goes north-west
  of the trap instead (strat rule and recording, 2026-12-31). In 28 such waves, the mean end went from 109.4 to 90.3 and
  all 28 got the multi of 4. Leaving out the bad food made no real difference (90.7).
  The defender takes the bad food back if the 48s runner goes west (strat rule, 2026-12-31).

### src/strategies/w9/w9-standard-healer.ts

- a 30s missed in its window gets its first food early in the second call, not at its rp (strat rule, 2026-12-25)
- `RPS_FROM`: The 18s's waits for the 36s's spawn food, so it dies before 87.0 on its own (strat rule: 1(36), was
  1(33)); the 6s's make-up foods still land from 33.0.
- `GOAL_END`: the end the main's cape stalls for (strat rule: 84.0 is rare)
- `RP_FOODS_FIRST`: the foods each rp gets before the 66s's (strat rule: at least 1)

### src/strategies/w9/w9-standard-main.ts

- `RP_PIN`: the main brings an rp healer that follows it out west to (39,35), which pins it on (37,35) in the healer
  player's reach, and moves out once it eats; the 2a fights the rest (strat rule, 2026-12-25). Letting go at 48.0 beat
  54.0 (800 seeds).
- `FIGHT.offLimits`: the main stays out of the healer spawn's sight until it dark bows the 48s fighter from x=26, just
  outside it (strat rule, 2026-12-25)

## Client interface and rendering

### src/gui/chat/chat-alerts.ts

- `ChatAlerts`: which messages make a tab flash, when it blinks, and that it stays blue until opened (client scripts 180,
  182 and 192)

### src/gui/chat/chat-filters.ts

- `press`: clicking the open tab collapses the chatbox in the resizable layouts (client scripts 175 and 2823)
- `tabOf`: which messages each tab shows (client script 193). Horn calls are public chat (RuneLite logs).
- `shows`: which messages a filter hides, never the player's own (client script 90)

### src/gui/chat/chat-scroll.ts

- `ARROW_STEP`: client scripts 32, 33 and 36: a held arrow scrolls 4 pixels each client cycle, and a wheel notch 45
- `drag`: Moves a dragged thumb with the pointer (client script 35).

### src/gui/chat/chat-tab-bar.ts

- `chatTabOptions`: the buttons' right-click options (interface 162)
- `FILTER_COLORS`: enum 3844

### src/gui/chat/chat-text.ts

- `HIGHLIGHTS`: the chat's highlight colors on each chatbox background, from client script 9790

### src/gui/chat/chatbox.ts

- `SIDES`: the scrollbar against either side of the frame (varbit 6374, script 923), and the message lines beside it,
  drawn 3 in
- `DIVIDER_Y`: the line above the input line, 15 pixels up from the frame's bottom (script 923)
- `STYLES`: How the chat draws with and without the transparent chatbox setting, from client scripts 84, 923 and
  rebuildchatbox.
- `modalOpen`: The chat then draws solid without its messages, input line and scrollbar, and takes every click (client
  scripts 908 and 922).
- `clickThrough`: Whether a transparent chatbox lets clicks on its messages through (client script 923).
- `interpolate`: the client script's interpolate for strip i of the chat's 20, as integer math

### src/gui/chat/spam.ts

- `SPAM`: the sim's messages that RuneLite logs with the type SPAM

### src/gui/gui-canvas.ts

- `BUTTON_CORNER`: the corners of an options button (client scripts 835 and 836)

### src/gui/interfaces/ba-widget.ts

- `heardLines`: the heard call over the row's lines: a style splits after its first slash ("Controlled/" over
  "Bullet/Wind"), and before a call every line shows the dashes, as logs show
- `partnerName`: the last row's own text in the cache (485.12 "Collector", 486.11 "Attacker", 487.11 "Healer", 488.11
  "Defender"), which RuneLite's "Show call change timer" (default on) overwrites.
- The call timer keeps the partner's horn, like the BA Minigame plugin. RuneLite's core Barbarian Assault plugin draws a
  clock there instead (left out)
- `ROWS`: positions and icons from the cache's widgets, 485 attacker, 486 collector, 487 defender, 488 healer

### src/gui/interfaces/destroy-confirm-interface.ts

- `MODAL_WIDTH`: Interface 584's layout, from its widgets and client scripts 814 and 815 (confirmdestroy_init and
  _setupbutton)
- `CLICKED_BUTTON_LABEL`: a clicked button's text, in the hovered color (client script 1651)
- `YES_KEYS`: the keys that answer the confirm, from script 814 (the BA arena isn't the zone where 1 does nothing)

### src/gui/interfaces/dialog-boxes.ts

- `LAYOUTS`: the text areas from the widget dumps (229.3, 193.2 and 217.6), and the offsets and continue lines measured
  against screenshots of 2026-11-19, since 229 nests in offset containers and 193's continue line is a script's child.
  217's offset comes from its centered containers, unchecked

### src/gui/interfaces/egg-launcher-layout.ts

- `TEXT_COLOR`: the yellow of the labels and counts, and the labels' color under the pointer (client script 45)
- `CLOSE_BUTTON`: The close button (495.47), whose sprite lights under the pointer (client script 44).

### src/gui/interfaces/main-modal-layouts.ts

- `LAYOUTS`: from the widget dumps, in the slot: 222's lines are children 1 to 11, and 748's are 3 to 13 in a box
  centered 3 right

### src/gui/interfaces/pin-pad.ts

- `PAD`: interface 213 from its widget dump and client scripts 228 (steelborder), 653 (bankpin_keypad_set) and 679
  (bankpin_button_setup), in pixels from the pad's top-left
- `HOVER_ALPHA`: the hovered box's white wash (transparency 245 of 255), which hides its digit
- `drawSteelBorder`: the steel border's backing, corners, edges and divider (script 228, without its close button)
- `shuffled`: the digit in each box and each digit's text offset, as script 653 deals them: 20 random swaps, then random
  offsets

### src/gui/interfaces/rock-options.ts

- `ROOT`: interface 219's layout for 5 options, from client scripts 58 and 59 (chatbox_multi_init and _addoption).
- `ROOT`: Its root sits at its own (20, 12) in the chatbox, not centered in the modal slot (screenshot, 2026-12-15)

### src/gui/interfaces/scroller-interface-texts.ts

- `NoteItem`: The text the server sets in each interface, from the RuneLite logs of 2026-11-19 unless noted.
- `"translated-note"`: the wiki's transcript, broken into lines like the scrawled note's (unlogged)
- `PRAYER_TEXT`: The message box (229) BA opens for a prayer click (RuneLite logs, 2026-10-26).
- `NOTE_SECOND_TEXT`: both notes behave the same (player report)

### src/gui/minimap/compass.ts

- `LOOKS`: the compass's options as client script 7045 sets them, and the yaw each faces (script 1050), clockwise from
  north

### src/gui/minimap/minimap-orbs.ts

- `FILL_TRANSPARENCY`: the fills' transparency out of 255, and the spec orb's without a special attack (script 2792)
- `drawOrbs`: Draws the shown orbs as client scripts 446, 82, 447 and 2069 fill them in.
- `drawOrbs`: Each one's text and the empty part of its globe show its value (script 449).
- `valueColor`: Returns an orb's text color: green when full, through yellow at half, to red when empty (script 449).

### src/gui/minimap/xp-drops.ts

- `AREA`: the drop area (122.17): 4 in from each side, below the counter and its progress bar (script 999), and
  6531/16384 of the container's height
- `ICON`: the smallest size (font 494, 16 pixel icons) and default speed (enum 1171's default, script 1004)
- `drawXpDrops`: laid out as the client does with position right and group off: scripts 1004, 1005 and 996
- `width`: the client's width with the icons it has: 15 each, then the gap and the text (script 996)

### src/gui/minimap/xp-orb.ts

- `drawXpOrb`: Draws the XP orb, lit while XP drops show, and in its hovered sprite under the pointer (script 1042).

### src/gui/overlay-layout/anchors.ts

- `anchorsOf`: The HUD container (164.15) matches the viewport container in the modern layout's widget dumps, and is
  assumed to in the classic one. RuneLite's OverlayManager adds the chat area's height to the chatbox's top while the
  chat is collapsed.
- `toAbsolute`: Returns the canvas point of a position counted from the origins (RuneLite's convertOriginToAbsolute).

### src/gui/overlay-layout/overlay-arranger.ts

- `OverlayArranger`: Lays out RuneLite's overlays in their snap corners, or where the player moved them.
- `OverlayArranger`: While overlays are managed (holding Alt), a drag moves an overlay or a corner, dropping an overlay
  on a corner snaps it there, and a right click resets one (RuneLite's OverlayRenderer).

### src/gui/overlay-layout/snap-corner.ts

- `SnapPosition`: RuneLite's overlay positions that stack overlays in a snap corner.
- `SPECS`: RuneLite's SnapCorners, in its order
- `SnapCorner`: A snap corner (RuneLite's SnapCorner): an anchor point that stacks overlays away from it, which can
  itself be dragged while overlays are managed.

### src/gui/overlays/plugin-overlays.ts

- `PRIORITY`: RuneLite's overlay priorities

### src/gui/plain/plain-font.ts

- `PlainFont`: Draws text in a system font, measured and placed as the client's bitmap fonts are.

### src/gui/replay/replay-steps.ts

- `alchSteps`: the spell in the spellbook, which opens the inventory (client script 2617), then the item.

### src/gui/sprites.ts

- `PIN_PAD_SPRITES`: The bank PIN pad's backing (script 228's tradebacking), divider, chest and coins, Exit backing and
  digit box.
- `FILTER_BUTTON_SPRITES`: The first of each state's nine filter button pieces, which run in order (client scripts 835
  and 836).
- `FILTER_BORDER_SPRITES`: The spellbook filter panel's stone border (client script 770).
- `EQUIPMENT_SPRITES`: The worn equipment tab's slot frame, each empty slot's icon (enum 904), and the lines between
  slots.
- `STONE_BUTTON_FIRST_SPRITE`: The first of a stone button's eight pieces: four corners, then the left, top, right and
  bottom edges (script 486).
- `SKILL_SPRITES`: The XP drops' skill icons (enum 255).
- `XP_ORB_SPRITES`: The XP drops orb off and on, and each hovered (script 1042).
- `PRAYER_SPRITES`: The prayer tab's lit glow (the standard book's, client script 547) and its prayer points icon.

### src/gui/tabs/account-tab.ts

- `WIDTH`: interface 109's Account page from its widget dump, in pixels from the tab's top-left: the sub-tab bar
  (109.1), then the page's sections under it (109.28), each with a heading and a button whose icons sit 7 pixels in from
  each side

### src/gui/tabs/combat-tab.ts

- `BUTTON_PLACES`: the style buttons' places as client script 7593 lays them out, filled in order
- `SPEC_TEXT`: client script 187 writes the text yellow while the spec is lit

### src/gui/tabs/emote-list.ts

- `EMOTES`: The emotes tab's emotes in its order, with their names (enum 1000) and unlocked icons (enum 1001).

### src/gui/tabs/emotes-tab.ts

- `LIST`: the emotes tab (interface 216) as client script 699 lays it out, in pixels from the tab's content: a list
  (216.1) of 48 pixel icons in 4 columns, and a scrollbar (216.4) right of it
- `WHEEL_STEP`: script 36 scrolls 45 pixels a wheel notch

### src/gui/tabs/equipment-tab.ts

- `ITEM_OFFSET`: client script 3282 draws the item a little in from the frame's corner, and the empty slot's icon
  centered
- `drawStoneButton`: Draws a stone button's four corners and its edges, with the center left open (client script 486).

### src/gui/tabs/prayer-tab.ts

- `GRID`: the prayer tab (interface 541) as client scripts 547 and 3154 lay it out, in pixels from the tab's content:
  buttons in 5 columns (541.3, 182 wide) spaced so the outer ones touch its edges, and a row along the bottom (541.5)
- `TOOLTIP`: client script 2701: a yellow box under the button, as wide as the grid allows, holding wrapped plain 12
  text
- `CYCLE_MS`: client script 837: a tooltip shows after 25 client cycles over a button, and at once on the next one
  within 10 more
- the points readout and the Filters button share the row's width in 3 equal gaps (client script 3154)
- `TooltipTimer`: Shows a prayer's tooltip once the pointer stays on its button long enough (client script 837).

### src/gui/tabs/side-panel-layout.ts

- `TabStone`: A tab's stone: the area that takes the tab's clicks, and the sprite it shows while the tab is open (enum
  1133).
- `tabsClose`: Whether clicking the open tab closes it (enum 1134).
- `oneRowMinWidth`: the chatbox's width and the two rows' width together (client script 920)
- `BORDER_STYLES`: The modern panel's size and border styles (client scripts 4127, 713 and 249), with the content
  centered.

### src/gui/tabs/side-panel.ts

- `PLAIN_OUTLINE`: the transparent side panel's background, at the transparency client script 907 gives it (of 255)
- `DISABLED_ICON_ALPHA`: the client's transparency for a button that can't be used (150 of 256, e.g. client script
  2614), which greys the icons of tabs the sim doesn't have, and the modern layout's logout button
- `TAB_OPTIONS`: each tab stone's options, as action logs and widget dumps show them.
- `TAB_OPTIONS`: Script 907 names the combat tab and adds the prayer and spellbook filtering options, which say Disable
  while filtering is on, as it is by default

### src/gui/tabs/spell-filters.ts

- `SPELL_FILTERS`: The spellbook's filter rows, top to bottom, each on by default (client script 2603).

### src/gui/tabs/spell-list.ts

- `SPELLS`: the standard spellbook from the game cache (enum 1982), in the client's order

### src/gui/tabs/spellbook-layout.ts

- `placeSpells`: Returns the spells that pass the filters, laid out as client script 2611 does.

### src/gui/tabs/spellbook-tab.ts

- `RULE_Y`: the rule under the title, and the end caps just below it (the border's 26 argument in client script 991)
- `TOOLTIP`: the tooltip's box and text width, with its transparency out of 255 and its edge colors (client script 2623)
- the text's width plus padding, centered in the tab (client script 2611)
- `drawPanelBorder`: the panel's stone border (client script 770), which reaches past its edges, with the rule under the
  title
- `selectedBy`: A spell on an NPC selects without runes, and the cast at the NPC fails, which red click lures use
  (player report)

### src/metronome/metronomes.ts

- `MAX_VOLUME`: The highest sound effect volume, as RuneLite's SoundEffectVolume has it.

### src/render/actor-stacks.ts

- `ActorStacks`: Of the actors standing still on a tile, it draws only the first added, and a click on it also lists the
  others (client `ou`, `kn.cu`, `om` and `aw` menus).

### src/render/motion/blows.ts

- `blowsOn`: fighters' and rangers' attacks on players, and arrows, claws and eggs on penance, start a flinch on the
  attack's tick, delayed until the projectile lands. Healer sprays and poison start none (logs).
- `blowsOn`: an egg makes its target flinch whatever its color (logs). Splashed penance are assumed not to.

### src/render/motion/egg-flights.ts

- `START_CYCLES`: the logged projectile: it starts this many client cycles after the shot, then flies 49 + 5 * distance
  more
- `EGG_ARC`: every logged egg (129, 2026-11-19)

### src/render/motion/ground-stacks.ts

- `pileLayers`: The top (0) is the priciest kind (the oldest of ties), then come the next two kinds (client `ar.en`).

### src/render/motion/npc-graphics.ts

- `latestGraphicOn`: an npc never lists two graphics in over 1,500 logged changes. The stun's birds (981) replaced blue's
  smoke (974) 5 to 30 cycles into it in 23 of 24 hits, and a spray (863) replaced smoke that hadn't started

### src/render/motion/npc-walk.ts

- `NpcWalk`: a sequence without movement blending stops the model, which then moves 8 fine units a cycle while over a
  tile behind (decompiled client, `ny`). Every penance attack and flinch is one (cache). Players' flinches blend, so
  players keep moving. No log has an npc model's place, only its tile.
- `HURRY`, `CATCH_UP`: the client's speeds with over 2 and over 3 tiles to walk.

### src/render/motion/player-motion.ts

- `HOLD_TICKS`, `WALKED_TILE_TICKS`, `RUN_TILE_TICKS`: the client holds a moving model during the shrink's animation
  (6525), then moves it at top speed until it catches up (decompiled client). The model's tiles match 8 shrinks logged
  mid-walk, besides one where a hit's animation replaced the shrink's (logs, 2026-12-26).

### src/render/motion/projectiles.ts

- `ARROW_ARC`: 2026-11-19 logs: every arrow, BA's and the penance rangers', has one arc and flies 5 + 5 * distance
  cycles from 41 cycles after the attack tick starts
- `DARK_BOW`: the dark bow's arrows leave together on flatter and steeper arcs, the second flying 14 + 10 * distance
  (logs: 3 shots)
- `VENATOR`: the venator's arrow starts 31 cycles in and flies 15 + 2 * distance (logs: 110 shots), and each bounce
  starts as the one before ends and flies 15 on a flat arc (logs: 40 bounces)
- `MSB_SPEC`: the msb spec's arrows start 20 and 50 cycles in and fly 13 and 3 at 1 tile (2 logged shots), so how they
  scale with distance is a stand-in that keeps the second landing 20 cycles after the first
- `DART`: the blowpipe's dart starts 32 cycles in and flies 5 * distance (outside BA, 2026-11-15); its arc is a stand-in
- `projectilesOf`: Returns the projectiles the client draws for the shot, with their logged timings and arcs.

### src/render/three/actors/actor-turning.ts

- `faceActor`: every client cycle, an actor turns toward the drawn position of the one it's interacting with, not its
  true tile (client 1.13.10, `no` in `client.java`)

### src/render/three/actors/played-clips.ts

- `playedClip`: the client keeps one sequence at a time, and a new one needs at least the last one's priority
  (`forcedPriority` in the cache). One that restarts itself continues instead, as the flinches' reply mode is 2.
- Players flinch with 424, or 403 with the defender's hammer and 1156 with a shield (cache). That the Book of Egg uses 424
  is assumed.
- `playerStarts`: penance act before players, so a flinch comes before the player's own action that tick.

### src/render/three/actors/player-turn-goal.ts

- `playerTurnGoal`: attackers faced their target in 545 of 553 logged frames, standing, walking or mid-swing

### src/render/three/actors/units.ts

- `heights`: the height the client last measured each npc's model at, which only happens while it draws the model

### src/render/three/arena/egg-hoppers.ts

- `hopperState`: Logs don't show the varbit, so the limits for partly full and full are a guess.

### src/render/three/arena/egg-launchers.ts

- `launcherClickables`: all 129 logged Shoot clicks were on the object. The NPC on top of it can only be examined (player
  report).

### src/render/three/effects/alch-graphics.ts

- `GRAPHIC_HEIGHT`: the graphic's height above the caster's feet in tiles, which no log has recorded yet

### src/render/three/effects/attack-graphics.ts

- `AttackGraphics`: the bows' launch graphics, the claws' swings and the ranger arrow's impact, with their heights and
  delays from logs. The magic shortbow's special, seen only with one arrow, is a stand-in.

### src/render/three/effects/egg-hits.ts

- `HIT_MODELS`: the graphics an egg plays as its flight ends: green's (876) and blue's smoke (974) on the target from
  logs, and red's mushroom cloud near the target's tile, since logs show no graphic on a healer a red egg hits (see
  `cloudTile`)
- `HIT_HEIGHTS`: spot anim heights in tiles: 876 and 974 logged at 60; red's is a stand-in
- `BIRDS_HEIGHT`: 981 logged at 160 on runners and healers
- `cloudTile`: a cloud centers on the landing tile when its 3x3 is free, else it shifts to the nearest 3x3 over the
  landing that is: north-east on the cannon platforms, 1 west beside the west one (player report)

### src/render/three/effects/pet-rock-stick.ts

- `FLIGHT`: Fetch's stick (logs, 2026-12-15, one throw): it leaves 160 cycles into the animation, flies 50, then plays
  its landing graphic where it lands
- `LANDING`: the tile north of the player, as in the one logged throw; other throws may land elsewhere

### src/render/three/effects/stall-graphics.ts

- `SHIELD_GRAPHIC_HEIGHT`: No log has it yet.
- `COMMORB_HEIGHT`: the commorb's spot anim height in tiles (logs, 2026-12-15)
- `EMOTE_GRAPHICS`: each emote's graphics by start cycle (logs, 2026-11-20): the Uri transform's briefcase, its
  teleport, and the smoke puffs as it starts and ends, which are graphics objects the actors draw over, and the zombie
  hand.
- `EMOTE_GRAPHICS`: The commorb's orb and the pet rock's Stay and Fetch graphics start with their animations (logs,
  2026-12-15)
- `StallGraphics`: Each faces their way, which no log has checked yet.

### src/render/three/effects/projectile-meshes.ts

- `ProjectileMeshes`: the penance rangers' arrow, the venator's arrow and the dart have see-through faces, which the
  client blends. A video of the rangers' arrow shows the same muted green.

### src/render/three/models/client-dump.ts

- `SceneDump`: the JSON a RuneLite debug plugin writes for a scene, in fine units (128 per tile) of the arena region

### src/render/three/models/face-order.ts

- `orderFaces`: Orders a model's faces as the client draws an actor (RuneLite's GPU plugin
  ModelUploader.uploadSortedModel): front faces far to near within each priority, priorities low to high, and the
  dynamic ones (10 and 11) between by distance.

### src/render/three/models/rig/frame-pose.ts

- `posedVertices`: Returns the vertices posed by the frame, as the client poses a merged model (RuneLite's
  ModelDefinition.animate): an origin transform sets the pivot to the middle of its labels' vertices across the whole
  model, and the transforms after it turn and scale about that pivot.

### src/render/three/orbit-camera.test.ts

- in frame logs, a held key turned 92 (yaw) or 44 (pitch) of 16384 units each 20ms client cycle once up to speed
- `camera`: in game at pitch 2600 of 16384, the camera sat 1968 units from its focus, and a 580 pixel viewport with a
  scale of 691 saw 45.5°, which is zoom 419

### src/render/three/orbit-camera.ts

- `FINE`: the client's camera, measured from frame logs, in fine units (128 to a tile) and angles of 16384 to a turn
- `PITCH_LIMITS`: the client's pitch limits in radians, and the wider ones of RuneLite's pitch relaxer (client `nd`)
- `ZOOM_VIEWPORT_HEIGHT`: a viewport this tall shows the zoom's focal length in pixels (client `bk.cm`)
- `KEY_YAW_SPEED`: top speeds in radians a second while an arrow key is held, from frame logs.
- `focalLength`: in pixels of a viewport ZOOM_VIEWPORT_HEIGHT tall (client `kw.bm`)

### src/render/three/screen-shapes.ts

- `Point`: RuneLite's OverlayUtil.renderPolygon: the border, then the fill over it

### src/ui/combat-level.ts

- `levelSuffix`: Returns the " (level-N)" the client writes after a player's or NPC's name, colored by how the level
  compares to the viewer's (client `xl` and `ap.fc`).

### src/ui/input/input.ts

- RuneLite's overlays take a press while they're managed, before the client does
- as in the client, a spell cast on items opens the inventory (client script 2617)
- `heldOption`: an item released before it drags runs the option its press found, wherever the pointer is (decompiled
  client, in-game check).
- `clickHiddenItem`: a held item clicks as soon as its tab closes, unless it's being dragged (decompiled client, player
  report).

### src/ui/menus/menu-options.ts

- `menuOptions`: the client lists Walk here without checking for a tile under the pointer, and sorts Examine below it
  (client 1.13.10, `av` in `dp.java`)
