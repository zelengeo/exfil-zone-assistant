# Combat Simulator

Body shows every hit zone for one loadout and one target. Selecting a zone opens Shots for
that exact result. Compare shows the same zones across all loadouts.

## The layers

| File | Answers |
|---|---|
| `utils/damage-calculations.ts` | what one shot does |
| `utils/target-model.ts` | what the target is made of, and what covers each part |
| `utils/scenario.ts` | what a magazine of them does, per zone, plus the verdict |
| `utils/spray.ts` | what happens when nobody aims |
| `utils/loadout.ts` | what the attacker brings |
| `utils/setup.ts` | how links, slot edits and the selected reading survive setup changes |
| `utils/shot-link.ts` | how to replay one impact in the Damage Model guide |

`calculateShotDamage` is the bottom of the stack and the only place the game's own arithmetic is
reproduced. `simulateCombat` walks shots until the target dies; `runScenario` runs that across
every zone and produces everything the page draws.

## The shot model, and what it has been wrong about

Read the comments in `damage-calculations.ts` before changing any of it — they cite the decompiled
functions each rule came from. The parts that have cost time:

- **Steam 1.8 applies firing power once** to base damage for body and gear.
  Earlier builds applied it twice on covered body hits. December raid comparisons supersede
  the September capture for this patch. Stopped body damage carries a separate 1.25 factor,
  inferred from vest hits. See extraction `docs/RAID_DAMAGE_1800.md` for assumptions and checks.
- **A part's `firingPowerModifier` is worth `1/0.2` to the sim.** `GetAttachmentModifiers` divides
  it before the consumer multiplies by 0.2, so `src/lib/gunsmith/assembly.ts` divides too. Adding it
  at face value under-counts every attachment fivefold, and does it invisibly, because the display
  scale is a separate line that was always right.
- **Firing power never touches penetration.** `ProcessDamageReceived` does not apply it there.
- **The penetration scalar is read on `armourClass - penetration`, clamped at -2**, not at 0.
  Clamping at 0 truncated the whole region where good ammo beats good armour and under-read every
  over-penetrating shot.
- **Use published coefficients directly.** The 1.8 extractor checks all four against the
  runtime profile and resolves omitted blunt scales there. Preserve numeric zero. See
  extraction `docs/WIKI_MERGE_AUDIT.md` for the older catalogue and range discrepancies.
  The simulator ignores legacy range samples because they can outlive a balance change.
- **Ballistic curves are keyed in centimetres**, and past point blank they supply the damage
  outright rather than scaling the round's own figure — so `damage` and `pellets` stop mattering
  beyond range 0. Every published round carries curves, so the no-curve fallback is unreachable in
  practice.

`utils/damage-calculations.test.ts` pins all four. Run `npm test` after touching this file.

## The target

There is no zone table any more. `target-model.ts` reads the shipped collision model out of
`src/lib/protection/`: thirteen capsules, the bone → part → HP mapping from `GetBodyPartDetail`, and
`Is Protected` run over each capsule's surface to measure what a vest actually reaches.

Two things that changed when `body-zones.ts` went, both of which move published numbers:

- **One damage multiplier per bone.** The old table carried a `damageModifier` and a
  `destroyedDamageModifier` and agreed with the extraction on neither — a thigh was rated 1.0 where
  `BodyPartDamageScalar` says 0.7. There is one scalar, keyed on the bone, and no destroyed-limb
  variant anywhere in the decompile.
- **The shot's direction is geometry.** `isZoneCoveredAtAngle` compared a wedge against an azimuth
  and ignored where the bone was. `frontCoverage` samples the capsule, keeps the half facing the
  shooter (+X) and runs the real test on those points. Aimed hits and spray both use the front.
  The shot sequence uses the protected path when the zone qualifies. Coverage is a surface
  fraction, never a penetration roll.

A helmet's cone regions are the holes in its shell. A compatible shield can fill them. The pieces
never stack. `headReadings` produces an entry per actual path (shell, shield, exposed). Both
pickers and the comparison use the same names. Shield condition follows helmet condition, including
when calculating the effective class. Gear with no published durability must say so.

## How to read the page

The body diagram is a reading of the collision model. Its drawing coordinates never enter the
damage calculation. Rotation remains useful on Items for examining the shape of protection.

- **Body** opens by default. A fresh URL demonstrates a vest. Older links without a vest stay bare.
  `BodyView` draws a flat silhouette, with one reading per bone. Switch between shots to kill
  and time to kill for the whole target, using the existing shot ramp for the colours. Mirror only the
  drawing, since left and right can have different coverage. Show separate head counts when
  protection splits the shot paths. Each number is a button opening its exact result in Shots.
- **Shots** defaults to upper chest, identified by bone rather than array position. `TargetView`
  shares `zoneSections` with Compare. The Hit zone picker in Shots and Range & spray groups
  matching limbs for the active loadout, preserving the exact side selected on Body or by a link.
  Changing ammunition or range keeps the zone. If a head reading disappears, `resolveZoneId`
  stays on the head.
- **Compare** groups mirrored limbs only when every loadout agrees on shots, time and protection.
  Compare coverage at the displayed precision. Keep the selected side for inspection.
  Keep all torso and head readings separate, even when they share an HP pool.
  A cell opens that loadout, zone and distance in Shots. Keep the gear and loadout editors in place.
- **Range & spray** owns the slider and shows the selected zone at the preset distances plus
  the active distance. Reuse the active reading. Compute the other cells only while visible
  with `outcomeFor`. Running every zone and the recoil estimate at every distance used to cost
  five extra complete scenarios per loadout.
- The verdict lives with the secondary analysis. **Best case** is the fewest rounds anywhere,
  **Aimed** is the fewest off the head, and **Spray** is the estimate below. These recommendations
  only change the inspected zone when a player chooses one.

## The spray estimate

`spray.ts` is the one figure on this page that models the **player** rather than the game, and it is
labelled an estimate everywhere it appears. It walks the gun's own recoil pattern
(`simulateRecoil`), samples the spread cone around each shot, tests where the round lands against
the capsules seen from the front, and resolves damage with the same `calculateShotDamage` — one
shared durability track per piece of gear, because a vest worn down by chest hits is the same vest
when a round strays onto a shoulder.

It is why spread and the two recoil axes reach anything at all: of the six figures the gunsmith
computes, only firing power and fire rate touch the damage model, and before this the bench was
disconnected from the outcome.

The formula is deliberately still open. `spray.test.ts` pins its *properties* — deterministic, the
distribution sums to one, scatter grows with range — rather than a golden number, because pinning
the number would be pinning the current guess.

## Loadout and target controls

The weapon and ammunition rows are separate entry points to one dialog. Search includes saved
Gunsmith builds, class and calibre. Keep a compatible round while changing builds. A new slot
exists only after confirmation, so cancelling a picker preserves the prior comparison. The four
slots can be selected or removed independently. Removing a slot leaves the remaining ids contiguous.

`ItemIcon`, `RarityBadge`, `GradeMeterInline` and the existing item and Gunsmith rankings keep
each item consistent with its catalogue entry. Rank firing power within the weapon class, damage
within the round's calibre, and durability within the entire gear shelf. Filtering the list must
never change a grade. RPM controls timing and has no grade.

`ClassLadder` is separate. Penetration and armour class share six rungs because the penetration
curve reads their difference. Print the number too. A worn item can lose class without dropping
a full rung. Zero durability bypasses the piece entirely. Keep the shared `Slider` for durability
and range so the handle reaches both endpoints on touch.

## Shots and grades

The shot ramp uses the shared grade colours from [ADR 0006](../../../docs/adr/0006-one-grade-scale-for-item-quality.md).
The old slate exception kept ember available for selection on the body canvas. The simulator no
longer needs it. Keep the figure beside the meter and derive labels from `SHOTS_RAMP`.

## The shot ladder

The `ZoneReadout` sequence previews nine shots and lets players open the full run. HP lost
and Wear are changes, while Armour left is a balance. Show the penetration chance on the hit
and keep the exact pre-hit and post-hit readings in the row disclosure.

- **`remainingHp` sums seven pools.** Aimed shots and spray share `health.ts`.
  Only excess over a non-vital pool scales and spreads to the other pools by current HP.
  The HP column shows the net change. `partHpBefore` records what the struck pool could still
  absorb. `ShotBreakdown` uses that and `scaledOverflow` to distinguish a partly depleted
  pool from an empty one. The final hit can consume less HP than the scaled hit, and pools
  below 0.5 HP after redistribution round down to zero.
- **Only derive the arithmetic for an expanded row.** Use `explainShot` with that zone's armour
  and pre-hit durability for damage at range, firing power, the class gap and the retained
  damage. The row follows the branch that resolved. The linked inspector compares both
  branches before HP limits. A broken piece gets no roll or wear, and a breaking hit can
  only spend the durability still available. Keep unknown durability separate from zero.
- **`effectiveArmorClass` is per shot, and it falls.** Durability scales the class itself rather
  than merely running out, so a class 6 plate at 12% durability rates 2.76, and 2.31 one round
  later. That is why the penetration figure moves down the ladder, and it is unreadable from the
  "class 6" on the panel header alone.
- **`isPenetrating` is not a roll.** `simulateCombat` passes `applyRandom: false`, so the ladder
  takes `penetrationChance > 0.5` — the likelier half of every roll. In game each shot is rolled, so
  a plate at 50% is drawn stopping the round when half the time it would not. The panel note says so.

`effectiveArmorClass` rides on `ShotResult` rather than being re-derived for the display. The
exported helper of the same name would give the same answer, but only if the caller reconstructs the
pre-shot durability, uses the *zone's* class rather than the item's headline, and reads the curve off
the right piece — three chances to drift from the model, for a number `calculateShotDamage` already
holds. It is `0` where no armour covered the hit.

The clock starts at the first impact, so there is one fewer interval than shots. Shot 99 can be a real kill.
Only report no kill when the target survived the cap. Keep the fatal marker independent of penetration and total remaining HP.

`damageGuideHref` sends the round, bone, raw firing power, range, gear and *pre-hit* durability
to the guide. Explicit `armor=none` distinguishes a bare zone from a direct visit to the worked
example. The inspector must preserve right limbs and distances between presets too.

## Naming the aimed zone

"Left upper arm" is an arbitrary pick. `DETAIL_SCALAR` rates both upper limbs at 0.7 and both lower
limbs at 0.5, so on a bare target four capsules return the same figure and the reader is told to aim
at one of them for no reason.

`aimedZoneLabel` folds only the zones that **actually return the same figure** into one name —
`LIMB_TIERS` offers "upper limbs" and "lower limbs", `ZONE_GROUP_PLURALS` offers the single-group
names, and a lone winner keeps its own label. The set is measured against the outcome every time,
never asserted, so a vest reaching a shoulder and not a thigh breaks the tie and the verdict goes
back to naming one zone. Same rule as the body figure's separate readings: a shared name is honest
only where the readings behind it agree.

## Fire mode

`Loadout.fireMode` is resolved once at construction by `resolveFireMode`, and it has to be, because
the two places it can live are not both reachable later. 38 of the 63 lower receivers author it; for
the rest — the AK-74N's among them — the only copy is on the **preset weapon**, which a `Loadout`
keeps only as an id. 33 of the 149 presets carry none either, and those resolve to null rather than
to a guess.

`sprayCadence` turns it into the words under the spray verdict. The estimate holds the trigger at
the gun's own fire rate whatever the receiver is, so the figure is meaningful on a bolt-action —
but labelling one "full auto" was simply false, which is what it used to do for every gun in the
game.

## State and links

`useCombatSim` owns the setup. The part index and body model arrive independently. Derive the
initial setup during render once the index is available and reconcile the zone against the actual
target. Memoise scenarios by loadouts, target and range. The Body metric is a display preference,
so switching it reuses those outcomes. Publish tab and metric changes immediately to keep reloads
consistent. Debounce the URL during setup edits.

Preserve the guide and Gunsmith link parameters. A preset uses `a0w`, a build uses `a0b` and
`a0n` with the existing Gunsmith encoding, and the round uses `a0a`. `slot` and `zone` restore
the selected cell. `v` records `body`, `read`, `compare` or `numbers`. Links with a `zone` and no
`v` still open Shots. `metric=time` keeps the Body view in seconds across tabs. Shots is the default.
Ignore legacy `f` to prevent a hidden change in coverage. The two-step
picker edits a draft in memory and never changes the share link until the player confirms.

Run `npm test -- src/app/combat-sim` for the damage, health, spray, setup and shot-link cases.

## The debug page

`/combat-sim/debug` runs scenarios against expected values, using `utils/combat-test-helper.ts` and
`utils/test-types.ts`. `combat-test-helper` is imported for its side effects, by both the debug page
and `CombatSimClient` — it is live tooling, not a test harness, and removing it breaks that page.
Fixtures live in `public/data/combat-sim-test-data.json`.
