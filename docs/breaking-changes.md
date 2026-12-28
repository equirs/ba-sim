# Breaking changes

Changes to the scripting API that can break existing scripts, newest first.

## 2026-12-28: scripts guess who penance target

A player can't see an npc's target, only the way it faces, so scripts now have to guess it too.

- `HealerView` and `CombatNpcView` have `facing` instead of `target`. Use `likelyTarget(p, npc)` from
  `ba-sim/utils/penance`, or `followsMe`, `luredTo`, `luredOntoRole` and `targetSlot` for players.
- `HealerView.destination` is gone. Use `healerHeading(p, healer)`, which also guesses.
- `HealerView.nextPosition` is now an estimate. It goes toward the healer's likely target, or on the way it last stepped.
- The `HealerTargetView` type is gone. `TargetGuess` replaces it.
- `playerSearchOn(healer)` takes the player first: `playerSearchOn(p, healer)`.

If a wrong guess would cost a lot, `checkFollowsMe` steps aside to see if the npc turns with the player.
