# GEMINI.md — Project Rules (Stairbound)

These rules are locked. Read them before changing anything in this repo.
See also `ARCHITECTURE.md` (Locked Project Rules and migration plan).

## 1. Stairbound: a world of its own

- The game is **Stairbound**. Nothing a player reads, sees or hears may come from Ragnarok Online, Hearthstone, an anime or any other work: no name, character, place, skill name, look or line. A renamed look-alike is not enough, the design itself has to be ours.
- Mechanics, numbers and ids are unchanged. Ids and code names (`jjk_`, `sk_`, `rz_`, `sl_`, `mvp_card_`, `loc_prontera`, the save keys `ro_*`) stay because saves point at them. Never show an id to the player.
- New names: `packages/shared-data/src/cards.json`, `heroes.json`, `quests.json`. Four guest trades: Clockwright (returner), Glasswright (limitless), Infernal Chef (curseking), Grave Conductor (shadowmonarch). Words: Crowns, Overlord, The Long Stair, Ward, Flurry, Edge, Strain, Find, Colossus, Lenses, Tempered Glass, Spice, Echoes, Spectacle.
- Boards: `board_aldermere`, `board_candlewick_court`, `board_the_long_stair` (each with `_pc`). A new board needs its line in `heroSlot.js`, its four places in `boardToys.js` SPOTS, its four props in `wreck.js` PROPS, then `python3 tools/make_shatter_art.py` (the broken props are made out of the painting) and `node tools/media_lock.mjs`.
- Decks lie on a landing of four steps in the stone of the board (`ui/board/deck_rest_<board>.webp`, `tools/make_deck_rest.py`; a new board needs one). `.deck-pile` and the first frame of a drawn card (`drawFx.js` STAND) share one angle. Card back: `assets/cardback_stair.webp` + `cls/cardback_stair.webp` (`tools/make_card_back.mjs`).
- **Every picture follows `ART_RULES.md`** (locked by the owner, 27 Dec 2026): one style text word for word, one head size for all heroes (30 % of the picture, eye line at 30 %), minions inside the middle half. A prompt for a new picture is the subject plus those rules.
- New pictures: `tools/new_art.json` says which old picture each `ow_*.png` replaces; `python3 tools/take_new_art.py <folder>` puts a batch in, then `python3 tools/make_motion_maps.py` and `node tools/media_lock.mjs`. They go to `public/assets/ow/` (small) and `public/assets/ow/hd/`. `test/own-world.test.mjs` fails when an old name comes back.
- Older sections of this file still use the old names. Read them as code names.

## 2. Locked gameplay and UI rules

- **Armor (Hearthstone original rule):** Armor counts as damage dealt (for Lifesteal, quests, etc.). Flag: `GAME_RULES.ARMOR_COUNTS_AS_DAMAGE_DEALT = true`.
- **Turn Timer:** does NOT pause when the Graveyard is opened. Flag: `GAME_RULES.TURN_TIMER_PAUSES_ON_GRAVEYARD = false`.
- **Forge:** Hold-Drag interaction only. No click-to-forge or other input. Weapons of Ragnarok Online (`weaponLv`) are refined +1 to +10 at the RO Forge; cards of other worlds have no "+": they are dragged onto the deck once (section 2bm).
- **Language:** UI defaults to English (`en`) with a 100% complete Thai (`th`) toggle. Every new UI string, card text, log line and banner needs both languages.

- **No monster Size:** this game has no Small / Medium / Large (or "Big") rule, although Ragnarok Online has one. Never add it to cards, Hero Powers or damage.

## 2b. Card text and hand buffs
- Cards print keyword NAMES only (`<b>Rush</b>`), never what they mean, and no flavor line (`flavor` / `flavorTH` fields show in Inspect). Definitions live in `classic/keywords.js` and show on hover, hold and Inspect.
- Card text is shown through `classic/cardText.js`: `keepWords()` breaks lines between words (EN + TH) and `liveText()` puts Spell Damage into the printed numbers. Never add `<br>` or spaces by hand to fix a line break.
- A new damage spell kind that uses `sd` also gets a line in `SPELL_NUMBERS` (`game-engine/src/preview.js`). `test/live-cards.test.mjs` checks every card.
- Hand buffs: `{ "kind": "buffHand", "atk": 1, "hp": 1, "type": "minion" | "weapon", "tribe": "...", "n": 1 }` (no `n` = every matching card). Works in spells, Arrival, Last Breath, Hero Powers and Locations.

## 2c. Titans
- A minion with `titan: [3 skills]` in `cards.json` uses one skill per turn (0 Mana, also on the turn it lands), each once; the one with `last: true` opens after the other two; it cannot attack until all three are used. Silence removes the skills and lets it attack.
- `film: "samurai"` on the last skill plays the ink film (`classic/fx/ultimate.js`, `classic/stage/film.js`). A new film needs an entry in `FILMS` with the eye positions of that card's art. Keep full-screen flashes to one or two per film.

## 2d. Sound
- Recorded sounds live in `apps/web-client/public/assets/audio/` and are listed in `audio-manifest.json` (`sfx`, `weapons`: card id -> weapon sound, `voices`: hero or card id -> play / attack / death / emote). Swapping or adding a file needs no code change.
- `match/samples.js` loads and plays them; `match/sound.js` decides which event uses which sound and falls back to its synth when a file is missing. All sound goes through `out(ac)` (one limiter).

## 2e. Full-screen art
- Art shown across the screen (cut-ins, films, result screen) must go through `classic/hd.js`. Source art under 512px gets a high-resolution version: `python3 tools/upscale_art.py in.webp assets/hd/<same name>.webp 3`, then add the file name to `HD` in `assets-manifest.json`. New full-screen art should be at least 1200px wide. A face that is not near the top of the picture needs an entry in `FACE`.

## 2f. Painted card frames
- Every card uses the painted frames in `assets/frames/` (`classic/cardSkin.js` + the PAINTED FRAMES block of `cardFrame.css`): one frame per class (its colour in the stone and the cracks), black stone and lava for MVP cards, ornate gold for golden copies, sculpted Mana / ATK / HP / Durability badges. The art lies behind the frame's window.
- Class frames are baked from the blank frame: `python3 tools/bake_frames.py <kit/frames> apps/web-client/public/assets/frames`. Never paint numbers or text into a frame.
- A golden card can have a real animation: add it to `FILMS` in `cardSkin.js` (muted webm + mp4 + a still in `assets/anim/`). All others use the living-art shader (section 2q). Make the files with `tools/make_golden_film.sh` (AV1 + H.264, 440x404, no sound, about 0.3 MB each); a clip loads only when its card is on screen, and 4 (phone) / 8 play at once.

2g. **Damage effects are shared by KIND and read off the card's art** (`STRIKE` in `classic/helpers.js` → `classic/fx/strikes.js`): what is it holding, what is it doing, in which colour. A ball and chain / axe / club is swung (and sweeps the row when it hits all), dragons breathe, Freeze is always cold blue. No per-card signature moves. Damage number: the red burst for everybody, the black ink cut (`.float.dmg.cut`) only for blades. Painted sprites (`assets/vfx/vfx_atlas.webp`, 4 x 2 cells, `SPR` in `fx/gl.js`) are quads inside the same particle system: spin, wipe and erode them, never paste one still.

2h. **Balance.** `pnpm sim:balance starters 40` / `pnpm sim:balance bosses 20` print win rates. Targets: every Starter deck 45-55 % against the others; every Tower boss about 50 % against the Starter decks (boss Health 30 to floor 30, 40 to floor 70, 50 above; no opening Armor). Tune cards or boss decks, then run both again.

2i. **Reborn, Elusive, Overload (X), Outcast, Overheal** are card fields (`reborn`, `elusive`, `overload: n`, `outcast: effect`, `overheal: effect`). `validTargets(g, side, spec, magic)`: pass `magic = true` for a Spell or Hero Power, which an Elusive minion cannot be the target of.

## 3. Single source of truth

- Game constants live in `packages/game-engine/src/rules.js` (`GAME_RULES`). `TURN_SECONDS` is defined there and only there; `apps/web-client` must import it from `@engine/rules.js`, never hard-code it.
- Card, hero, quest and asset data live in `packages/shared-data`.

## 2bc. Hands (`match/input.js`, `match/why.js`)
- One action ahead: while the board still plays (`st.pendingFx`) the player may choose, drag and aim; the last thing asked for waits (`soon`, a pulse on it) and is done by `flush()` when the board is still. A choice window, a turn change and the end of the match close the door (`locked`).
- A "no" is never silent: `S.refuse(el, text, point)` shakes the thing, says why (EN + TH from `why.js`) and lights up the Mana or the Taunt minions. A new rule that forbids something needs its reason in `why.js`.
- Pace: a player's action ends with its last blow; the breath between actions is only the enemy's and AUTO's (`S.acted` in turns.js). `banner()` stops waiting after 480 ms and fades over what follows.

- Dragging: `S.playLine` ('on' / 'in' / 'back') shows the line at `PLAY_Y` that a card without a target has to cross. The click that ends a drag is ignored until the next press (`st.noClick`), no timers.
- Touch: a tap on an enemy minion opens its preview at once (unless a target is being chosen), holding anything does after 290 ms.
- Sound off silences the music too (`hush` in sound.js): it stops where it is and goes on from there. No sound may have a `null` stand-in.

## 2bd. Blows on the picture (`stage/impact.js`, `stage/numbers.js`)
- One director: `X.strikeFrame(p, amt)` (6-7 light, 8+ heavy), `impactFrame` (a named beat), `crackFrame` (armour, Divine Shield, the lethal blow). Within 180 ms only a higher tier may follow. Never call two for one blow.
- No CSS `filter` on `#stage` or `#shaker` (tested): `#plate` (sheets that blend with the board, `display:contents` so that they can; a phone gets the dark one alone) and `#veil` (long scenes) do it with opacity.
- `VFX.hitstop` also stops the board: `holdAll` pauses the running lunges (`track`), `recoil` starts when it ends, `X.held()` waits for it. New motion of a fighter goes through `track`.
- `lungeBack(el, lg, thrown, heft)`: `V.heftOf(id, atk)` makes a giant slow and heavy, a small one quick.
- A number has ONE canvas, also when it breaks (`pieces`). `stackStep` keeps numbers on one unit apart. Restart a CSS animation with `X.again(el, cls)`, never `void el.offsetWidth`.

## 2be. Glass (`stage/glass.js`)
- Drawn by code on small canvases in `#glassLayer`, over the effects and under the numbers: `pane` (Deflect), `orb` ('on' / 'hit' / 'off': the shell of Infinity, its picture at rest is `--inf-shell`), `tear` (World Slash: pieces of the real board picture lift along the cut and close again, always slanted like the cut in the film). `shards(n)` = broken glass, `web(rays, rings)` = cracks out of one point. The reference clips gave the idea and the timing only.

## 2bf. Four set pieces (`stage/spectacle.js`, `fx/spectacle.js`)
- Satella's Arrival = `blackHole`, Miwa's killing blow = `skyCut` (on copies, like the Death Duel), Mutilate = `rushHit` / `rushEnd` (one dash for every hit), Sonic Blow = `roSonicRush` + `rattle` (eight cuts, one number). They only show what the engine has decided; `playEvents` puts everyone back in its `finally`. Reduced motion or no WebGL: the plain effect.

## 4. Before every push

Both commands must pass with 0 errors:

```bash
pnpm sim:verify     # data integrity + drop-rate audit
pnpm test           # engine unit tests (packages/game-engine/test)
pnpm qa:mobile      # Playwright mobile QA at 844x390 + 667x375 (needs Playwright + a served build, QA_URL=...)
pnpm build:client   # production build of apps/web-client
```

Do not push if either fails. CI (`.github/workflows/pages.yml`) runs the same checks.

## 5. Repo hygiene

- Do not commit large single-file HTML builds (such as the old `ro-card-duel.html`) or copy them into `apps/web-client/public/`; everything there is shipped in the Pages artifact.
- Use `pnpm install --frozen-lockfile` in CI; commit `pnpm-lock.yaml` changes with the dependency change.

## 2j. Menus
- Every menu screen uses `ui/metaKit.js` (`topbar`, `toast`, `modal`, export / import modals), the icons of `ui/icons.js` (no emoji) and `ui/metaTheme.css` (obsidian + gold over `assets/ui/bg_*.webp`, class `meta-stage bg-…`). No `alert()`. Add `entering(box, sel)` so the fade plays when a screen opens, not on every redraw.

## 2k. Board gimmicks
- The turn timer (`TURN_SECONDS`) is opt-in in solo play: the clock button or the phone menu, saved in `localStorage ro_turn_timer_v1`, off by default; PvP always runs it. When it runs, the rules of section 1 still hold (no pause for Graveyard, Forge or Discover). The rope is `stage/rope.js`. The clock is held (rope glowing, not burning) only while an action plays (`st.pendingFx`): `match/clock.js`, tested in `input.test.mjs`.
- Opening: `stage/intro.js` (VS slam, coin, about 3 s, any click skips). While `st.intro` is true no modal opens and no timer runs, so tests wait for `#mullOk`.
- `stage/boardToys.js`, `stage/cardTilt.js` and `ui/dustFx.js` are decoration only: they never touch the engine, never sit over a playable area and stop moving with reduced motion. Hover tilt uses skew + rotate, never `perspective()` (it blurs the enlarged card).

## 2l. Living board and packs
- `stage/ambient.js`: one small canvas of air per board (sunlit dust, petals and embers, arcane sparks and mist), 30 fps at most. It halves, then stops, on a slow device, stops after 45 s without input or in a hidden tab, and never runs with reduced motion. `S.airState()` tells why. Add a board = add an entry to `AIR`.
- Clickable scenery: `SPOTS` in `stage/boardToys.js` (stage coordinates of the painting), its burst in `recipes.js` `toy()`, its sound in `TOY` of `match/sound.js`. Hidden on phones, where a stray tap is likely.
- Pack reveal: `ui/packFx.js`. Legendary and Golden cards charge, then burst; "Reveal All" plays them one by one after the ordinary cards.

## 2m. First duel and Settings
- `match/tutorial.js`: a scripted two-turn fight (Swordsman against Archer) offered in a welcome window on a save nobody has played on. The rules are the real engine; `tutorialRules` only limits which move may come next. It gives no gold and no stats. `tutorialDone` is in the v2 save; replay it from Settings (gear on the main menu).
- Each step is one short title and one short line (EN + TH). A new step = an entry in `STEPS` plus where to point in `aimOf`.
- Browser tests on fresh saves set `localStorage ro_qa_no_tutorial`; `qa/tutorial-qa.mjs` plays the lesson itself.

## 2n. Gojo and Sukuna
- Classes `limitless` and `curseking`; every rule lives in `game-engine/src/jjk.js` (tests: `test/jjk.test.mjs`), limits in `rules.js` (`SIX_EYES_MAX`, `CURSED_FINGERS_MAX`, `SHRINE_ECHOES`).
- One Six Eyes is spent by itself on the next Limitless spell for (1) less (on Reverse Cursed Technique: for the draw). Infinity negates one hit to the Hero, whatever its size; only World Cutting Slash goes through it, and Domain Amplification tears it.
- Sukuna's minion stats are above the supplied kit on purpose: the kit's own numbers won about 31 %. Measure with `pnpm sim:balance starters` before touching them.
- Resource pill: `renderJjk` in `stage.js` (it moves left when a weapon is equipped). Painted techniques: `fx/jjk.js`, sprite cells 8-15, loaded only when one of the classes is in the match. Domains: `stage/domain.js`.
- `setHTML` compares the whole child list before touching anything; keep it that way (patching half a list emptied the finger pips).

## 2o. Sounds
- `audio/anime/` = the anime combat pack, cut so that the blow is at the start, levelled to the older set. `SFX.cue(name, opt, fallback)` plays one for a technique; `weapons` in `audio-manifest.json` gives a card its own cut. Shared moments: attack whoosh, big-number hit, Divine Shield, blade equip, VS slam, defeat.
- `audio/magic/` = the magic and epic pack (`CAST` in `sound.js` gives each element its wind-up). Its shock, boom and quake replace three clips of the anime pack, because the pack marks them as free of voices.
- HD art goes in an `hd/` folder next to the small picture.

## 2p. MVP card drop
- Two rolls: `RO_MVP_CARD_DROP_RATE` (0.01%, RO), then `MVP_GOLDEN_RATE` (50%) only when a card dropped. `grantMvpCard` keeps one copy; a golden one replaces the normal one.
- Scene: `match/mvpDrop.js` (times in `T`). A normal drop must never tease a golden one: it just ends. Try it at `?demo=mvp` (`ui/mvpDemo.js`, never touches the save).

## 2q. Golden cards without a clip
- `shaders/goldenCardShader.js` draws a transparent layer over the untouched picture: only fire, magic and lightning in it move, in place, plus light and quiet weather per element. See all of them at `?demo=gold`.
- Never move, zoom or redraw the whole picture (v2.0.81 did: the owner found it blurry and got motion sick). The layer sits above the frame, cut to its window; below the frame it costs a quarter of the sharpness. Check with a Laplacian against the normal card.
- New art: add its file name with an effect to `golden-kinds.json` (dust, star, fire, ice, bolt, thunder, holy, mist, blood, venom, wind, petal: choose by looking at the picture), then `python3 tools/make_motion_maps.py`. A test fails when either is missing. Replaced art: `make_motion_maps.py <file>`.

## 2r. Safari / iPhone
- `src/platform.js` (`IS_IOS`, `IS_WEBKIT`): WebKit kills the page over its GPU or memory limit. There: no OffscreenCanvas hand-over or createImageBitmap, golden effects at 256 px / dpr 1 and at most 8, 2 clips at once, no background download of the whole art set (offline play has only what was already seen).
- No WebGL context before the first golden picture is on screen. Videos never go in the service worker lists (`pwa-precache.mjs` throws). No regex lookbehind. Tests: `safari.test.mjs`.

## 2s. Pictures that are there in time
- `match/images.js`: `pinImages` (frames, badges, card back: loaded once by `ui/boot.js` behind the loading screen, never dropped) and `preloadImages` (a small LRU for art). The loading screen is plain markup in `index.html`; it leaves after 2.5 s at most.
- Frames are `<img decoding="sync">` inside the card, not CSS backgrounds: Chrome paints a big background some frames after the element, which is why golden frames popped in. `.dz img` has a placeholder colour, so a picture with holes needs `background:none`.
- Match: the VS opening hides this board, both heroes and both hands; then the decks; then tokens. The enemy reveal waits for its own picture (900 ms at most).
- Collection: a card whose art is missing shows its back (`.hb-card.late`), never an empty frame. The neighbouring pages load when the reader stops; pages flipped past stop loading (`dropPending`).

## 2t. Layered sounds (recipes)
- `match/recipes.js` is the only place a recipe is written: 2-3 clips with `delayMs`, `gain`, `rate`, optional `hp` (high-pass) and `lenMs`. `hit` = when the blow is heard. Hear them all at `?demo=sfx` (`ui/sfxLab.js`).
- `SFX.playRecipe(id, { hitIn, part })`: the wind-up starts early and the blow plays on contact, so a layer never makes a hit late (`lunge` plays the lead, `blow` the rest). While a clip is missing the old single sound plays.
- New clips: `tools/prepare_sfx.py <pack>` (cuts the wait before the blow, levels, mono), then `tools/analyze_sfx.py` -> `tools/sfx-catalog.json`. Read the catalogue, not the file name: `sword_ring_19` is a boom (the same recording as `cannon_boom_08`). The test wants something crisp in every recipe and never two heavy low layers.
- Cards with a `cut_*` sound keep it. `spells` in `audio-manifest.json` gives a card's wind-up a recipe. The master ends in a limiter and a soft clipper (`out()` in `sound.js`).

## 2u. Numbers in the Combat Log, and room around cards
- The engine writes every point of damage and healing: `withSource(g, name, fn)` names the cause, `dealDamage` / `heal` call `tally()` (`state.js`). An attack writes onto its own line, `Marin attacks Poring (-3, takes -1).`; everything else gets `↳ Magnum Break: Poring -2`. New code that deals damage outside a card, power or attack must be wrapped too; `log-thai.test.mjs` compares the log with the `dmg` / `heal` events of 120 matches. New kinds of line need their Thai pattern in `classic/i18n.js`.
- Hand on large screens: see 2v.
- The start of a duel is an opaque curtain, and the corner buttons are hidden while it is closed. The enemy's card stands right of the open log.
- `#mulliganCards`, `#mulliganOverlay` and `.mull-flag` in `classic.css` are leftovers of the old build: the live Mulligan is `.mull-panel` / `.mull-x` (`match/modals.js`).

## 2v. PC layout (`#clsRoot.desk`)
- Mouse screens over 1000 x 560 follow the Hearthstone PC board: your Hero sits on the hand, the hand is centred at the bottom (`DESK` in `stage.js`), Mana is right of it, the enemy hand is top centre. The boards have their own files (`board_*_pc.webp`, `tools/make_pc_boards.py`): the alcove of your Hero is higher there. Phones and tablets keep the older boards and layout.
- A resting hand card runs off the bottom edge on purpose; its name and numbers stay in sight. Hover shows it whole.
- `.desk.desk` in the rules is there to win over older `:not(.compact) #id` rules.
- The Job Quest is a pin (`!`) at the top of the Hero: the rim fills up, the count shows for a moment when it moves, card, reward and count are on hover / hold. Secrets sit beside it.
- `hd/` art: a real large original is always best. Install one with `python3 tools/upscale_art.py --native original.png name.webp` and add the name to `HD_NATIVE` in `assets-manifest.json` (then `--all` never overwrites it; all 27 Hero portraits are real ones). The rest is enlarged by `--all` with a small network taught on the game's own art (`tools/train_upscale.py`, checked against the real Acolyte, SSIM 0.93; no sharpening beyond what the tool does, it breaks edges). Every Hero has an `hd/` file: the Victory screen draws it over 1100 px wide. New Hero art: add it to `HD`. Replacing a picture under the same name: raise `MEDIA_CACHE` in `public/sw.js`.

## 2w. Ultimate sounds
- `assets/sfx/anime_ult/` holds the one blow (or the rise into it) cut out of each 2-9 s scene (`tools/prepare_sfx.py`, table `anime_ult`). `audio-manifest.json` -> `hits`: card id -> the recipe heard when its spell or skill lands; the painted techniques in `fx/jjk.js` call theirs with `land(id, fallback)`.
- A card that is still arriving never uses its own `hits` sound (`enteringUntil`), so an entrance is not mixed up with the skill after it.

## 2x. Finisher films
- `stage/film.js` is the projector: it plays a plan (cues, jolts, name, `open`, `hit`) and `draw(t)`. `fx/ultimate.js` = the Samurai Specter, `fx/films.js` = Hollow Purple, Unlimited Void, Fuga, World Cutting Slash, Malevolent Shrine (`FILM_OF` card id -> film, `FILM_SPECS`). A film replaces the Legendary cut-in, the wind-up and the wave; the damage of the spell lands when the picture tears open on the real board.
- A film is made from our own card art (`hd/`) and portrait plus shaders. Never cut pictures or sounds out of anime, films or other games: references are for rhythm and ideas only. The film sounds are synthesised by `python3 tools/make_film_sfx.py`.
- New film: scenes in `SCENES`, a spec in `FILM_SPECS`, the id in `FILM_OF`, a character in `GLYPH`. Under 5.5 s, tap to skip, no more than three full-screen flashes in any second, `prefers-reduced-motion` gets the normal cast. The test `finisher films` checks order and sounds. It can be watched from the card screen in My Collection.
- `playRecipe(id, { part: 'hit' })` plays the blow now; before v2.0.88 it came late by the length of the wind-up.

## 2y. Collection on a phone, deck pile
- On phones in landscape (`max-height:520px`) My Collection and the Deck Builder are one screen: tabs, one row of 4 large cards (`PER` in `hsScreens.js`), one filter row; only the deck list scrolls. The rare deck buttons are behind `#hbMore`. Styles: end of `metaTheme.css`.
- The deck pile is cards standing on their lower edge seen from above, like Hearthstone: the top of the card back points to the gilded edges (`.stack::after`, turned 90 degrees); a drawn card leaves the pile in the same pose (`dlT` in `drawFx.js`).

## 2z. Painted RO skills (`fx/ro.js`)
- Sixteen supplied pictures in one 4x4 sheet (`assets/vfx/vfx_ro_atlas.webp`, texture unit 3, cells `RO.*` = 32-47 in `gl.js`; order from `ro-vfx-manifest.json`), loaded 3.5 s after a duel starts. The JJK/Sukuna sheet is separate; never merge them (iOS limit 2048 px).
- Every skill is three beats (gather, contact, what stays on the ground) and its promise resolves AT contact. Card id or `power:<hero>` -> skill: `STRIKE` in `helpers.js`; heals and blessings: `AURA` in `ro.js`. While the sheet is not loaded the card uses its ordinary effect.
- In a barrage each shot calls the skill once with `k` < 0.7: the big picture is drawn once per volley (`volleyAt`).

## 2aa. RO ultimates (`ro_asura`, `ro_meteor`, `ro_sonic`)
- `lib` films in `fx/films.js`: crest over the greyed board, the Hero's face, one held breath, then the picture breaks onto the live board (glass, a burning rift, seven ribbons). Full 2.3 s the first time in a duel, when it kills, and in Inspect; `brief` (about 1.3 s, damage at 0.7 s) for a repeat (`seen` in `stage/film.js`, keyed by the duel).
- The face comes from `spec.hero` (a 1536 px `hd/` portrait), not from the caster; new ones need the two eye positions. The title is the card's own name on a slanted banner, `sub` in EN and TH.
- At the hit, `VFX.ultBurst(spec.burst, points)` plays the painted skill on the board, a ground mark, 75 ms of slow particles (`G.hitstop`) and two seconds of embers, cinders or shadow. When bolts strike at random (Tetra Vortex) the film opens and the bolts then fall one by one.
- Sounds: `make_film_sfx.py` (crest, breath, skyfall, chi_fist, ribbons) and our own packs. Sound packs whose own manifest names another game as the source are not used.

## 2ab. Class balance against the Tower
- Two numbers per class, always checked together: `winrate.mjs starters` (45-55 %) and `winrate.mjs bosses` (aim 45-65 %). Boss fights last about 38 turns, class duels about 22, so a card's late value counts double in the Tower and early tempo counts double in duels: move strength between the two to fix one number without the other.
- `GAME_RULES.TOWER_FATIGUE_CAP`: against a boss an empty deck costs the climber at most 3 per draw (the boss still takes 1, 2, 3...). Without it Magician and Acolyte lost to their own deck. UI text reads `nextFatigue()`.

## 2ac. Shooters, quest view, enemy card, first hints
- `AIM` in `helpers.js` (read off the ART): a card with a gun, a bow, a cannon or empty casting hands shoots (`takeAim` + `castProjectile`); everyone else lunges. A minion that holds a sword, an axe or a spear must have that sound in `audio-manifest.json` -> `weapons`; the default comes from tribe and class and is often wrong for bosses. New minions: check both.
- Quest pin, on hover / hold: `showQuest` in `stage/preview.js` (quest, progress arrow, job cards) across the middle of the board, same on phones.
- `showReveal` never shows an empty frame: the card lies face down until its picture is decoded, then turns over. `soon()` in `match.js` loads the art of both hands and both next draws first.
- `match/firstHints.js`: three hints for the first real match of a save without a lesson (`localStorage ro_first_hints_v1`).
- `triggerShake(px, dir, roll)`: a direction for slams and cuts; without one it shakes every way. `VFX.hitstop(ms, scale)` slows particles only.
- Mastery stays as decided: the Golden Hero at 25 wins is the only reward.

## 2ad. The 3rd job
- `heroes.json` -> `nextQuest`: playing a 2nd job's card starts that quest at once (no card, no Mana, event `queststart`); its reward is the 3rd job's card. Until v2.0.96 nothing read `nextQuest`, so only Super Novice, Kagerou and Rebellion were ever seen.
- Most games reach it, in the Tower almost always. A 3rd job's Hero Power must be a plain step up from the 2nd one; its strength counts most in long games, so tune it with `winrate.mjs bosses`, and use the quest's `goal` for when it arrives (change `goal`, `desc` and the quest card's text together).
- Returner, Gojo and Sukuna have no jobs: their decks carry a little more early strength instead.
- Tower bosses: Health stays 30 / 40 / 50 with no opening Armor; difficulty lives in the Hero Power (Armor, small AoE, healing). Aim: the climber wins about 60 % on floors 4-30 and about 50 % from there up.

## 2ae. Every job has its own portrait
- All 44 class portraits exist (`portrait_<job>.webp` 512 px + `hd/` 1536 px): same person per class line, older and stronger per tier. A new job needs: both files, `PORTRAITS`, `HD` and `HD_NATIVE` in `assets-manifest.json`, a kind in `golden-kinds.json`, and `python3 tools/make_motion_maps.py`. `golden-art.test.mjs` checks that no two jobs share a picture.
- The Sonic film shows the Assassin (`spec.hero`), because its banner names him.
- `jobchange` carries `from`: `heroShown` in `stage.js` keeps the old face, name and Hero Power on the board until the cut-in has played.

## 2af. Fixes from the 24 Dec audit
- `sw.js`: install is all or nothing (a failed file keeps the old version in charge) and `navigate` never stores the online index.html, so the offline page always matches its cached JS. Do not add a `.catch()` to the install.
- `input.js`: every drag listens to its own `pointerId` only; a second finger can neither drop nor start a drag.
- Leaving a running match always asks (`askLeave`, our own window: `confirm()` drops Android out of full screen).
- Practice boss fights count for the daily boss quest and nothing else.
- `healSave` (meta.js) runs on every load: unusable parts of a pasted save are dropped. Every save carries `rev` and `savedAt` for a later cloud save.
- The offline art set (about 50 MB) is downloaded only if the player says yes (`pwa.js`, asked once after the first match; switch in Settings; never on Safari / iOS).

## 2ag. A running match is saved
- `engine/save.js`: `saveGame(g)` / `loadGame(data, gameData)` (6 KB). Everything in `g` must stay plain JSON (no functions, Maps, Sets); `save.test.mjs` plays 300 matches that are saved and loaded before every action and must come out event for event the same.
- `match/savedMatch.js` writes it after every action (`M.save`, called by `afterAction`, at the start and by the Forge), so a reload can neither lose a match nor undo a move. It is removed in the same moment the result is recorded.
- The Hub offers "Continue your match?" once per visit and before a new match starts. A match has one owner tab; an older tab steps back to the Hub.
- Weekly Run: closing the app keeps the fight. Only losing, "Leave" or "Give up" ends the run. If a saved match cannot be loaded after an update, the same floor is fought again.
- `M.asking` is the open leave window: AUTO waits for it, `leave()` closes it.
- Every bug fix gets a lasting test: engine and save logic in `packages/game-engine/test` (`client.test.mjs` loads web-client modules in Node), touch and screens in `qa/duel-flow-qa.mjs`.

## 2ah. How every card strikes, and the signs a minion wears
- Every card that deals damage when played has its own motion (`STRIKE` in `classic/helpers.js`); the last 29 cards use `classic/fx/moves.js` (kinds `mv*`), read off the card's art. Pictures: `assets/vfx/vfx_moves_atlas.webp`, made by `tools/make_move_sheet.py` (cells `MV.*` in `gl.js`, texture unit 4). A motion must also work without the sheet. Same rule as always: gather, one clear contact, aftermath; the promise resolves AT contact.
- Every minion and weapon is either in `AIM` (it shoots) or in `classic/melee.js` (one of 11 ways: cut, thrust, smash, claw, bite, dive, bounce, fist, charge, ghost, elem). The way picks the flight, the mark on the target and the sound. A new card needs one of the two; a test says which is missing.
- Engine event `cast { side, id, from, target }`: a random spell (Copycat Scroll, Super Novice EX...) says what it became. Never a Secret. The card is shown, goes into History and strikes with its own motion.
- Signature cards carry no `id` in `cards.json`: playback adds it, or their `STRIKE` entry is never found.
- Signs (`classic/symbols.js`): a CHARM hangs on the lower edge (what the minion does: skull = Last Breath, split heart = Lifesteal, flask = Poisonous, axe, spiked buckler, star, book, green heart, snowflake, lance, bolt = Passive); an AURA is its whole frame (steel shield = Taunt, golden bubble, blue ring = Reborn, golden mist = Elusive, wind, ice crystals = Frozen, grey smoke = Stealth, pink ribbons of light = Silenced; painted by `tools/make_state_art.py` into `assets/ui/state/`, green z z z = cannot attack yet). At most two charms and "+N"; one aura in full, the others are still lines. What you can do now (green frame) is never covered. The same drawing stands beside the definition (`kwTip`). A new sign needs a drawing, a line in `charmsOf()` and a definition in EN + TH.

## 2ai. The last blow (Finish)
- `classic/finishers.js` decides HOW a Hero falls from how the card strikes: `BY_WAY` (melee), `BY_STRIKE` (motion), `BY_STYLE` (element) lead to one of 13 falls. A new way / motion needs an entry; a test checks it. So every card has a finish without a film per card.
- `classic/fx/finish.js` draws them (`gl.finishPortrait`: convex pieces of the portrait with `act`, `tone`, `eat`). Portraits break, burn or fly: never blood. `classic/stage/finish.js` does the slow motion and the close-up (board and effect canvases scale together around the Hero, so positions stay true) and always puts speed, lens and listener back (`closeFinish` in the `finally` of `playEvents`). About 3 s; a tap hurries it; reduced motion skips the slow part.
- The slowest moment is AT the blow, not before it: `landed()` holds for `HOLD` ms with every running animation of the stage at a fifth of its speed (`crawl`), the lens goes from 1.26 to 1.62 and slides towards the middle, film bars (`#finBars`, screen px) close in, one deep note. The numbers layer `#fx` scales with the board. A new thing the finish turns on must be turned off in `closeFinish`; QA test 13 looks for leftovers.

## 2aj. Pictures of a match
- `match/loadout.js`: `matchLoadout()` lists only what this match can show (hands, both decks, then tokens and Job Cards), `runLoadout()` loads it in that order. The VS screen stays until board, Heroes, frames, hands and decks are in (decks: at most 5 s more; 14 s in all). AUTO and a continued match get a plain cover, only when it is needed.
- `images.js`: a failed picture is asked for again (0.5 s, 2 s); the pictures of the match are held until it ends (`holdMatch` / `releaseMatch`) and on phones what the menus had decoded is dropped first. `healImages` is the last net for every `<img>`.
- Online matches: call the same two functions when an opponent is found. Never send the enemy's real deck list to the browser: send all cards of that class.

## 2ak. Sung Jinwoo (`shadowmonarch`, faction `sl`)
- Rules in `packages/game-engine/src/sl.js`: Shadow Souls (0 to 10, `SHADOW_SOULS_MAX`; +1 whenever an enemy minion dies), Hero Power "Arise!" (1/1 Shadow Infantry; a 2/2 Knight if an enemy minion died this turn, or for 1 Soul), weapons with a bonus, Domain. Events `souls`, `feast`, `weaken`. Tests: `sl.test.mjs`.
- The numbers are NOT those of the first design (75% wins). Tuned to about 50% over 2,080 games; every class stays inside 45 to 55%. Re-measure after any change.
- Pictures: 19 painted effects baked by `tools/make_sl_sheet.py` into `assets/vfx/vfx_sl_atlas.webp` (cells `SL.*`, texture unit 5); drawn by `classic/fx/sl.js`. The atlas and the two film pictures are loaded with the match only when Jinwoo is in it.
- Film `sl_arise` (`fx/films.js`, scenes `sl_seal`, `sl_portrait`, `sl_army`): "ARISE!", full once, short afterwards, tap to skip, off with reduced motion.
- Music: `match/theme.js` lists a song per Hero (intro + loop points, streamed, never decoded whole). It replaces the synth music when that Hero is in the match and Music is on; it stops with the page hidden. Songs live in `assets/audio/bgm/` and are not in the sound catalogue. Only songs the owner has the rights to.
- A song can grow with the Hero (`jobs` in `THEMES`): the Archer's plays a lone violin as Archer, the orchestra from the 2nd job, the climax from the 3rd (`SFX.jobSong`, called by the `jobchange` event). It jumps on the bar (`bar`, 2 s = 120 BPM) and crosses over a third of a second. Only 1 match in 5 reaches the 3rd job, so never tie a whole song to it.
- Mix: a song joins BEHIND the limiter (`out(ac).music`), gives up some deep bass and some 3 kHz for good (`ROOM`), and `makeDuck` dips it under every recorded sound, deeper for a louder one. A new song needs nothing more than its line in `THEMES`; set `vol` so that blows stay in front.

## 2al. Films of minions
- A minion gets a film only if its Arrival hits hard (`FILM_OF` in `stage/film.js`, a spec with `self: true` in `fx/films.js`; `min` = the least damage for it): Dark Lord, Ifrit, Naght Sieger, Entweihen, Emilia (Memory 3), Nanami (only the blow for 5). Light damage keeps its motion on the board. No hit = no film, then the normal cut-in.
- Order: it lands, then the film, then everyone is hit at once. Full (about 2.1 s) once per match, about 1.3 s afterwards; tap to skip; off with reduced motion.
- **Every film needs a technique of its own**, never the same film in another colour. The old recipe (glowing eyes, ink frames, screen breaks) is gone: the player must not be able to guess the next cut. A test checks that no two films open with the same scene.
  Hollow Purple = two printing plates slide into one colour; Unlimited Void = into his eye, again and again; Fuga = a woodblock print that burns; World Slash = one line over the real board; Malevolent Shrine = blood fills the real board, he is in the reflection; Asura Strike = five spheres go into the fist and light him; Meteor = only a growing shadow on the real board; Sonic Blow = a strip of film; Arise = a shadow theatre; Samurai = ink and cuts; Dark Lord = eyes in the dark (the only film with it) and seven stones; Ifrit = a camera running along its body; Naght = a comic page; Entweihen = stained glass; Emilia = frost on the player's own screen; Nanami = a measured line.
  `live: true` in a spec: the first scene is drawn over the real board. Free ideas: paper cut-out, map, mirror, security camera, chess board, music score.
- They are drawn from the card's own picture (u_card), so a new film adds no download.
- Meteor opens in space (`me_space`), cuts to the real board under a growing light (`wideAt: 2` = the scene from which the board may be hidden), then the impact. Crusch (`crusch_gale`, `lift: true`): the minion that is hit is taken off the board (its own picture = `u_tgt`, its size = `u_rad`), whirled up, cut four times from four sides and driven back down. `long: true` allows 3.3 s instead of 2.5 s; use it only for a film in three acts.

## 2am. Damage numbers
- `classic/stage/numbers.js`: a number is made of what hit (`LOOKS`: fire, ice, lightning, shadow, holy, wind, poison, arcane, bullet, steel = blade, stone = blunt) and weighs what it says (`weightOf`: 1-2 hops, 3-4 pops, 5-7 is slammed, 8+ falls from above and cracks the board). A blade also cuts an elemental number in two.
- Drawn once per look and size on a canvas (cache), then only moved. It must be readable within a tenth of a second: dark edge, light rim. Healing and words keep `.float`.

## 2an. The scenery breaks and is mended
- `classic/stage/wreck.js` (show only, the engine knows nothing of it): damage 5+ or a sweep for 2+ breaks one prop, 8+ or a sweep for 4+ breaks all, 3-4 rattles them. Two `turn` events later a crew of Porings mends one prop at a time; poked they drop the hammer, a new heavy blow drives them off until next turn. Nothing waits for it.
- Props per board in `PROPS` (all three boards; `phone: false` = not shown on phones; `spotKey` = the clickable place it is). A new board needs its own broken pictures and its own crew. Pictures are cut by `tools/make_wreck_art.py`; the broken fountain is a repaint of the board's own corner, so it must be made again if that board picture changes.

## 2ao. Domain Expansion (`packages/game-engine/src/domain.js`)
- `p.domain = { id: 'void' | 'shrine', barrier, max, left, cast, dmg }`, stays open for `DOMAIN_TURNS`. Always replace the object, never change it in place: the AI thinks on copies that share it.
- Everybody can play with it: damage the caster's Hero takes from the enemy comes off the Barrier. At 0 it breaks: the breaker draws a card, the caster has no Hero Power on its next turn (`p.burnout`).
- Only one Domain at a time. A second one clashes: the lower Barrier is taken off the higher one, which stays open.
- Unlimited Void: enemy cards cost (1) more, its strongest minion is Frozen each turn. Malevolent Shrine: cuts every enemy when it opens and again at each of the caster's turn ends.
- Opened by the card, or once per match by the Hero Power (`domainPower` in heroes.json) after `DOMAIN_CHARGE` = 5 spells. Barriers are in rules.js. Domain Amplification takes 4 off an enemy Barrier.
- Events `domain`, `barrier`, `clash`; the plaque and the board change are in `classic/stage/domain.js`.
- Win rates measured for these two only (Gojo about 52 %, Sukuna about 48 %). The full table and the bosses have NOT been measured since this change: do it with the next balance pass.

## 2ap. Class picker by world
- `WORLDS` in `ui/duel.js` (RO, Re:Zero, Jujutsu, Solo Leveling): small tabs, one world at a time, the last one is remembered. A new faction needs an entry there or its Heroes cannot be picked.

## 2aq. Three recommended decks per class
- `balanced` = the Starter Original (`deck` in heroes.json, also what the AI plays); `aggro` and `control` = `packages/shared-data/src/decks.json`. Rules around them: `buildRecommended`, `styleOf`, `allRecipes` in `starterDecks.js`. The class picker offers all three (`.cs-style`), a deck that is exactly one of them wears its name.
- Every card of all three is owned from the start and cannot be disenchanted, so a player can mix them into a deck of their own. Changing a list changes what everybody owns.
- 26 cards were added for them (14 Neutral monsters, 4 each for Gojo, Sukuna, Jinwoo). RO race, element and skills from ratemyserver.net (renewal mob db, 24 Dec 2026): Hornet, Desert Wolf, Kobold Archer, Explosion, High Orc, Injustice, Executioner, Ghoul, Gazeti, Violy, Medusa, Ice Titan, Loli Ruri, Chimera.
- Balanced 26 Dec 2026: 42 of 42 inside 45-55 % (before: 26). See 2bh.
- A card whose picture has not come yet is listed in `ART_PENDING` (assets-manifest.json) and shows its own icon and colours (`iconArt` in classic/helpers.js); a skill of an advanced job shows that job's portrait. When the picture arrives: add it to `CARD_ARTS`, take it off the list (a test checks both).

## 2ar. Testing decks without the work exploding
- `pnpm sim:decks` (`apps/balance-cli/src/decks.mjs`): every recommended deck against the 14 balanced decks only, so a new deck adds 13 pairs, not a row and a column. Results are remembered in `apps/balance-cli/results.json` with a fingerprint of both lists, of what their cards do and of the engine; only what changed is played again, and a deck stops as soon as its answer is clear. All 42 from nothing: about 6 minutes on 2 cores. Commit results.json with the change that caused it.
- What it does not see: aggro against control of another class. Sample that by hand before calling a deck finished.
- `limits.test.mjs` caps growth: 3 recommended decks a class, 30 Neutral cards, every card in at least one recommended deck (the list of exceptions may only get shorter). Raise a cap only on purpose.
- The look-ahead AI shares the cards in the deck between its copies of the match (`preview.js`): never change a card object that is still in the deck, replace it (`{ ...card }`). A test plays matches and checks that thinking changes nothing.

## 2as. Windows on a phone
- The board is scaled to about 0.4 on a phone, so a window inside it must never keep the board's scale (`zoom: var(--sc)`): give it real px in the block "phones: windows are laid out in real px" at the end of `classic.css`. Letters at least 12 px, things to press at least 44 px. `mobile-qa.mjs` measures the Weapon Forge, the job choice and the graveyard; add a new window there.
- `signImg` (keyword signs) writes width and height into the picture: `classic.css` is only loaded in a match.
- Desktop Combat Log: a 48 px button on top of the History rail; the log unrolls downwards under it. The button never moves or changes its size.

## 2at. The impact frame (`classic/stage/impact.js`)
- `X.crackFrame(p, kind)`: a third of a second of negative, then black and white, with cracks drawn by code. `heavy` = a hit of 8 or more, `steel` = Hero Armor of 3 or more broken to 0, `gold` = a Divine Shield. About 3 per match: keep it rare, or it stops meaning anything.
- At most one per 900 ms (a sweep that breaks four shields shows one; flashes stay under 3 a second), none during a close-up (films, the finish has its own), none with reduced motion.

## 2au. Dragging from the hand
- The card on show (Peek) is the card that is played: when the finger has slid to a neighbour before it pulls up, `input.js` takes over that card (`S.peeked()`). A mobile QA check plays it by touch.

## 2av. Block, Thorns, Freeze and Frozen
- **Block X** (`m.block`, `m.blockTurn`): the first ATTACK against the minion each turn deals X less, before Divine Shield. Only damage with `opts.strike` counts (a swing of a minion or a Hero); spells, Cleave's neighbours and the answer to its own attack do not. Piercing does not ignore it. **Thorns X** (`m.thorns`, before v2.0.119 called Counter): whoever attacks it takes X more, also a Hero with a weapon (not one that is Immune while attacking). Both are certain, never a chance: the preview and the lethal skull must stay right.
- Freeze (แช่แข็ง) is what a card does, Frozen (ถูกแช่แข็ง) is the state. A card that prints both explains only Freeze.
- **Dodge** (หลบหลีก, `m.dodge`): the first attack misses. **Parry** (ปัดสวน, `m.parry`): the same, and the attacker takes its own blow INSTEAD of the usual answer (Thorns still adds). Only `opts.strike` damage; Dodge goes before Parry, both before Block and Divine Shield, and nothing brings them back. Parry is the strongest: Epic or better, few cards. **Deflect** (ปัดสกิล, `m.deflect`): the first enemy Spell or Hero Power AIMED at the minion does nothing at all (`deflects` in actions.js); friendly ones, sweeps, random hits and Arrivals pass. **Elusive** is ล็อกไม่ติด in Thai (หลบหลีก is Dodge now).
- On screen: Parry = `guardFx` / `clang` in playback.js (gold, steel on steel, the body swings), at the moment of contact. Deflect = a pane of glass in front of the minion (`X.glass.pane`): the spell flies to the pane, never to the minion, and glances off along it. A film of a spell is not played when the spell is deflected.

## 2aw. A trap is sprung where it happens (`classic/stage/trap.js`, `classic/fx/traps.js`)
- The one that set it off walks half way (or stands where it just landed), "click", its card turns over beside it, the trap goes off right there and throws it back home; the damage numbers follow, all at once. Never a window over the whole board. Yours is gold, the enemy's red.
- The engine's `secret` event carries `on`, `target` (who set it off) and `to` (what it was going for). A new trap card needs a line in `BLOW` (how it looks) and in `MARK` (how its damage looks); a test checks both. The one who was caught always ends at home before the next event, so deaths and attacks after it start from the right place.

## 2ax. The tempo of a spell (`classic/fx/forms.js`, `classic/stage/cast.js`)
- Measured against Hearthstone: the thing exists BEFORE it is let go. While you aim, the card burns up and becomes the spell, which hangs at your Hero (that wait costs nothing); cancel = the card is back. AUTO, the enemy and spells without a target take shape first (`need` seconds), through the same code.
- Every damage spell and every aimed spell works this way. `FORM` = spells whose own flight is written there (Cold Bolt, Jupitel, the arrow rains); all others hold a picture by the way they strike (`THING`, by the STRIKE kind; a new kind needs a line, tested), draw back, burst, and their strike takes over. A spell that hurts nobody flies to its target by itself (`toss`). Time to take shape: 0.42 s (up to 3 mana), 0.6 (4-5), 0.85 (6+), 40 % shorter from the third spell of a turn.
- On release: a short draw back, slow start, fast arrival. First the blow is seen, the number follows 0.19 s later and stays longer. 6+ mana may take about 2 s to the first hit. A new one = a line in `FORM` (`make` returns `go`, and `shot` for a rain); a test runs every form. Its `h.launch` / `h.drop` must always end the held particles.
- The board is a table seen from above: whatever falls out of the sky is announced by its shadow (`shade`): a small faint dot that grows, darkens and slides in under the thing until they meet.
- Every palette counts: a new one in `gl.js` needs `u_pal[3 x palettes]` (tested), otherwise it silently draws in another colour.
- Falling strikes call `base.shadeAt(x, y, width, seconds until contact)`.
- The aiming arrow: red blocks with the board between them, faint at the caster. A spell is aimed from the Hero, a Battlecry from its card.

## 2ay. Shot from afar, a minion answers (`hitBack` in `classic/stage/playback.js`)
- Every minion and every Hero runs up to its target, also one with a bow, a gun or a spell (`aimOf` in helpers.js): it stops at arm's length (`point` in melee.js) and its own weapon does the rest (`VFX.pointBlank`: bow, gun, magic, blade). Both damages fall in the same instant, and Dodge, Parry, Thorns and whatever comes next need one picture only. Nobody shoots across the board in an attack: that needed an answer of its own and got in the way of Parry.

## 2az. The cast bar (`CAST` in `classic/stage/cast.js`)
- In Ragnarok a gauge over the caster's head starts black and fills with green; the skill goes when it is full. Here too, for cards that are Ragnarok skills WITH a cast time (looked up in rAthena `db/pre-re/skill_db.yml`, never guessed); instant skills and heroes of other worlds have none. Short / medium / long casts take 0.55 / 0.75 / 0.95 s. It already fills while the player aims, so a good aim waits for nothing.

## 2ba. Bleed X and the Death Duel (`tickBleed` in `combat.js`, `deathDuel` in `effects.js`, `classic/stage/duel.js`, `classic/fx/duel.js`)
- **Bleed X** (after For The King II: rare but heavy): X damage at every second end of turn (either side's), twice. Again = X adds up, the clock goes on. Healing (also at full Health) or Silence stops it; Divine Shield takes the hit; minions only. Fields `bleed` / `bleedIn` / `bleedLeft`; events `bleed`, `bleedhit` (before its `dmg`), `bleedstop`. A card gives it with `"bleed": X` on a `damage` effect or with `bleedMinion`.
- **Death Duel**: steal 1/1 for good, then blow for blow until one falls (12 rounds at most). Everything between the events `duel` and `duelend` is one scene, played on copies of the two minions; the fallen need no second death. Reduced motion: the blows show like any others.
- On the board Bleed is two runs of blood below the Health drop that drip, and a red glow (`stage/bloodDrip.js`, faster on the turn it opens, `.soon`), without a number. The numbers stand in the status list.
- **Status list** (as Hearthstone lists enchantments): `m.ench = [{ n, a, h, kw, c }]`, one row per giver in the order received. `withSource` credits every change of Attack, Health or keywords to the card that runs (`credit` / `enchSeen` in `state.js`), so new cards need nothing; a change a minion makes to itself inside another card's effect goes through `byItself`. Silence empties it; AI copies skip it (`noEnch`). `enchHTML` in `stage/preview.js` draws it **under the card** (desktop and phones; on phones the card shrinks for a long list), then Silenced, Frozen, Bleed, damage and when it can attack. **Right of the card** stand only the meanings of the keywords. The notes never repeat what the card shows (rarity, tribe, element).
- Dark Lord keeps his Meteor (he casts Meteor Storm in RO); the duel belongs to the Doppelganger.

## 2bb. The minion on the board: painted kit (`classic/symbols.js` BOARD_ART / STATE_ART / CHARMS, last blocks of `classic.css`)
- Frames `assets/ui/board` (288 x 360): normal, golden (`.golden`), legendary (`.is-legend`, wins over golden, which then turns the dragon gold), location (`.is-location`). They are `.minion::before` above the portrait; the glow for ready / rush / selected / targetable / titan / location is one shape behind it, `.minion::after`. Selected is white: no other state is.
- State rings `assets/ui/state` (288 x 336). Reborn (`reborn_veins`) is our own: `tools/make_state_rings.py`. Windfury is no picture: `stage/wind.js` draws it on a canvas, after the measured original: one straight, soft, see-through band shoots from the left rim to the right one (0.36 s), stays (0.46 s), its tail follows; along lines the user drew, at most **two at a time**, fading out on the frame, the portrait bent behind it. Not thin hard strokes ("cat scratches"), not curling ribbons ("worms"). Taunt stands behind the frame so golden and Legendary stay visible; smoke and mist turn. `mainAura` + `.calm` as before. `burn`, `poison`, `bleed` are loaded and have a class (`.m-ring`), no rule shows them yet: Bleed is the blood below the Health drop.
- Charms `assets/ui/charms` (128 x 128), one file per name in CHARMS, also next to the definitions. Auras keep a small SVG for theirs. `tools/make_state_art.py` made the old ice / smoke / silence: do not run it over the kit.
- **Never replace a picture or sound under its old name**: the service worker keeps it for everybody who has played before (new CSS + old smoke = a grey square on the board). New name, then `node tools/media_lock.mjs`; a test compares.
- Attack disc, Health drop and element stones: `assets/frames/mf_*.webp`. The five stones are the same on cards, minions and Heroes (Wind is green, Shadow purple).
- `raiseRow` counts per minion (one may strike and answer at once) and `settleRows` puts every row down when a chain is over.
- Bots on screen find what single checks miss: start matches with `auto: true`, and whenever nothing moves compare every number, state and row with the engine.

## 2bg. Heroes stand in the board's own arches (`classic/heroSlot.js`, `classic/heroFace.js`)
- No frame of ours: the picture fills the arch painted on each board. `SLOT` holds the inner edge of the gold rim for every board picture, computer and phone; `setBoard` gives `.hero` its place and size, `--arch` (clip-path) and `--lift` (how far the badges stand up where the hand or a row begins above the foot). A new board needs a line in `SLOT` (a test checks).
- `FACE`: middle of the face, eye line and height of the head of every portrait, so all faces are about the same size with the eyes at one height. A new portrait needs a line (a test checks).
- States are light on the rim (`.hero-rim`): blue class 2, purple class 3, gold Golden Hero, green can attack, red target or enraged. The user wants NO name and NO class label on the hero.
- The arch is also the mask of Windfury (`wind.js`) and of the falling portrait (`u_box` = 2 + s in gl.js).

## 2bh. Balance pass, 26 Dec 2026
- Allowed by the user: any card number or a new style of play inside the theme. NEVER touched: the 30 Health of a class and the Health of the Endless Tower bosses.
- Duels: 42 of 42 recommended decks inside 45-55 %. Tower: bosses win 36-56 % (GTB 36, on an early floor, left easier).
- Jinwoo hung on one card: without Monarch's Domain he fell from 49 % to 27 %. It is now 2 minions, Rush, 2 damage (numbers in its `effect`: raise, dmg), and his daily cards are stronger.
- Acolyte won only 31 % against the Tower: her cards were fine, the recommended deck had too few big minions for a long match. 4 cards changed (in: Margaretha, Valkyrie Seraph, Stalactic Golem, High Orc; out: Angeling, Lex Divina, Grand Cross, Resurrection, one each): Tower 50 %, duels 50 %.
- Still uneven: against the Tower Merchant wins 65 %, Archer 61; the lowest are Thief and Returner, 45.

## 2bi. The bots and the balance bench (`packages/game-engine/src/ai.js`, `apps/balance-cli/src/`)
- Both bots look for a sure kill first (`killingMove`, `finishMove`). The look-ahead bot also values a finished quest, Coins/Zeny, weapons, Locations and waits for Combo, Memory and finishers (`tooEarly`).
- `pnpm sim:bot` (20-30 s): does the bot play each deck the right way? Kills missed, mana wasted, idle minions, cards played without their condition. Run it after any change to a mechanic: a win rate from a bot that misplays a deck is worthless.
- `pnpm sim:try change.json [n]`: what if? Nothing in the game changes. `pnpm sim:tune [class:style,...] --write`: swaps cards until a deck is inside 45-55 % (about 1 min a deck). Then always confirm with `pnpm sim:decks`.
- The same bench as a page for a phone: `apps/balance-cli/web/` (`pnpm lab:web [out]` bundles the engine and data into index.html + sim.js; rebuild it after a card or bot change). Its Copy button gives JSON for `sim:try`; `heroes` and `decks` in it are read by the page only.
- Jinwoo won 72 % in the Tower: long matches let him cast Monarch's Domain (without it 55 %). Now the Domain gives Rush but no +1/+1, and his balanced deck has fewer late cards: Tower 54 % with the bot of that day, 67 % with the stronger one (class average 60 %), duels 49 %. Measure a Tower change with n=60 for one class (`lab.tower(n, undefined, [class])`): n=24 was 5 points off.
- Control decks win more in the Tower for every class (Archer 82, Jinwoo 79, Sukuna 78): fewer bosses punish slow play. Not changed.
- A stronger bot moves every number: after a change in `ai.js` run `pnpm sim:botduel` (new bot against the committed one, same decks), then `sim:decks` and `sim:tune` again.
- 26 Dec 2026, after an outside review: the look-ahead reads both seeds two moves deep AND scores sure moves the same way (deepening only the unsure ones did nothing: 48.5 %), sees an attack as the follow-up, and sees every target. Together 54.0 % +-1.3 against the old bot, 5,600 matches.
- Bosses use the simple bot, so the Tower now reads easier (classes win 47-71 %, average 60): that is the AUTO player getting better, not the bosses getting weaker.
- `decks.mjs`: the fingerprint now covers the whole job tree (quests, later Hero Powers, signature cards), Kafra rewards, and every card for decks that create random ones. Draws and stalls are counted apart; results.json is written whole or not at all; stopping early needs 95 % over three looks (z 2.289); `--meta` plays all three styles of every class.

## 2bj. A card does what the skill does in RO (`packages/game-engine/test/original.test.mjs`)
- Corrected against irowiki / divine-pride, 26 Dec 2026: Cold Bolt is now Frost Diver (it freezes); Suffragium: only the next Spell is cheaper; Magnus Exorcismus: more to Undead and Demons; Adoramus lowers Attack; Lex Aeterna doubles the next damage (`m.aeterna`, a cross of light on the minion); Kaizel gives Reborn; Kaupe, Cicada and Wind Walk give Dodge; Final Strike burns your own Hero; Heat Barrel spends Coins; Asura Strike, Tiger Cannon, Hundred Spears and Metallic Sound have no element; Frus is a Neutral Demon.
- Hero Powers named after the class's own skills: Bard, Assassin, Priest, Wizard, Merchant, Royal Guard.
- Not verified, left as it was: the element of Acid Demonstration. Left on purpose: Provoke (friendly Taunt buff), Mirror Image (copies a minion).

## 2bk. One picture for each number (last block of `classic.css`, `cardFrame.css`, `cardSkin.js`)
- The same on cards, minions, Heroes, weapon, Hero Power and HUD: Attack = round shield with the sword (`badge_atk`), Health = drop of blood (`mf_hp`), Mana = blue crystal (`badge_mana`; spent = darker, Overload = red), Durability = dark shield (`badge_dur`), Armor = steel shield (`badge_armor_plain`). A new place that shows one of these numbers uses these variables, never a new drawing.
- The hold-to-peek panel on phones may not clip (`overflow`): the crystal, the numbers and the tag stand outside their card. `mobile-qa.mjs` checks it with Bellion.

## 2bl. Smooth on a phone (`stage/warm.js`, `fx/governor.js`)
- Read from the player's own clip (FPS panel, 26 Dec 2026): frames of 100-170 ms when the enemy showed a card of another class (Novice casts random spells), when a minion broke and at a job change. The bot was not the cause: 99 % of its decisions take under 6 ms here.
- `warmEvents` decodes the pictures and the frame of every card in the engine's events before they play; `warmPortraits` puts the portraits on the GPU while nothing happens; `showReveal` waits at most 90 ms for a decoded card.
- The combat log is written only while it can be seen. A hidden list that is measured on every render cost 15-33 ms at 4x CPU slowdown.
- Effects quality: `createGovernor`, tested in `governor.test.mjs`. Trace with CPU throttling before and after any change here.
- Measured against the released build, six runs each of the same Jinwoo - Novice match at 4x CPU slowdown: work blocks over 100 ms 8.7 -> 6.0 a run, time in blocks over 50 ms -9 %. One run proves nothing here: they spread from 4 to 11. What a real phone spends on decoding pictures and on the GPU is not in these numbers.
- Checked after a second outside review and NOT done, with the reason: a Web Worker for the bot (a decision takes 27 ms at the very most at 4x slowdown; thinking and drawing are now a frame apart, `aiPlan`), a delayed match save (4 ms at most, and a match could be lost), a lower effects resolution on phones (the player's complaint was coarse sparks). "effects 1 (40%)" on the FPS panel means one particle, drawn at 40 % resolution.
- Phones: whatever glows for as long as it is there pulses by opacity or scale, never by an animated `filter` (last block of `classic.css`).

## 2bm. Two forges (`packages/game-engine/src/forge.js`, `stage/forgeSmash.js`)
- A card of a world outside Ragnarok Online with `forge: '<id>_forged'` is dragged onto the player's own deck: 2 Mana (`FORGE_COST`), once, and the card in hand becomes that token card for good. Its attack, Durability and cost stay; only the effect grows. Text: "<b>Forge:</b> ..." says what gets better, `*_forged` carries the full stronger text and never a `forge` of its own.
- To give a card a Forge: add the field, the token card (EN + TH) and its line in `forge.test.mjs`. Nothing in the UI needs to know the card.
- The hammer is painted by `tools/make_forge_hammer.py`, our own picture. It is loaded with the match only when a deck holds such a card.
- The enemy forges face down: event and log carry no card name (`forge.test.mjs`).

## 2bn. The bot thinks about the next turn (`ai.js`, `apps/balance-cli/src/puzzles.mjs`)
- `enemyReply` takes away what the enemy minions will do next turn, an attack is judged together with the attacks that can follow it (`chain`), and what a minion leaves behind when it dies counts. Weights `reply` and `chain` were chosen by self-play: 54.9 % ±2.1 against the bot before.
- The enemy on normal difficulty picks its cards by a table and its attacks by the look-ahead; bosses and Hard duels (`aiDiff 'mvp'`) use the look-ahead for all of it. A decision takes 14 ms at most.
- Bots forge and refine with Mana that is left over, and only steps that cannot fail.
- "A person would have ..." becomes a puzzle: one board, one right idea (`pnpm sim:puzzles`). `puzzles.test.mjs` keeps the solved ones solved.
- What a bot remembers between two moves is on `g` (`g.killAsked`), never in a WeakMap: a saved match must go on the same.
- The bosses use this bot too, so they grew by 10 to 30 %. They were brought back to 46-55 % against the balanced decks by smaller numbers in their Hero Powers (`power`, `phase2Power`, `p2Effect` in heroes.json, text with them), never by Health. Card swaps hardly move a boss; one point of Armor in the power moves it 5-10 %. Try with `pnpm sim:try` (`heroes` + `tower`), 24 matches a class or more.

## 2bo. The balance run in one command (`apps/balance-cli/src/balance.mjs`, `balance.bat`)
- `pnpm balance` measures the 42 decks in duels and the 14 balanced ones against the bosses, tunes what is outside with `tune.mjs --fast`, measures again, keeps the best state seen (Ctrl+C too) and writes `apps/balance-cli/report.txt`. Options: `--check`, `--rounds`, `--games`, `--cores`. No packages needed, so it runs from a plain download.
- `--fast` searches with a quick bot against six fixed foes on the same seeds and lets only the three best lists play the full bot. About 80 s a deck on two cores instead of 15 minutes. The quick bot's own win rates mean nothing; only the change does (r 0.5-0.65 in duels, 0.66-0.86 against bosses).
- A balanced deck is judged twice: duels 45-55 %, bosses 44-60 %. Tuned for duels alone, Swordsman ran to 66 % against bosses. The tuner never adds neutral cards to a class.
- Why classes differ against bosses: a boss has 30-50 Health and gains about 20 Armor, so matches last 30-45 turns. Classes that empty their hand (Gojo, Ninja) ran dry; a sweep with a body (Dragon Breath) is what carried Swordsman.
- `sim:pairs` lists lopsided pairs (70 % or more), `feel.mjs stats` the vanilla test, `feel.mjs burst` finishes from the hand; `sim:try` with `"help": true` prints drawn and opening-hand win rates. The bots never mulligan.
- Magician against Archer (28 % for the balanced deck, about 10 % for the control deck) was a matter of small bodies: 1-damage arrows ate them. Sturdier walls helped, neither Block (it only counts for attacks) nor weaker traps did: Safety Wall, Ice Wall and Wind Ghost (`mg_lov`) have 5 Health, Bathory (`mg_sp_rec`) 4, and the decks hold more bodies and fewer single bolts. Judge one pair with 1000 matches: at 200 it still moves by 10 %.
- `sim:pairs` replays every suspect 400 times: at 40 games 17 pairs looked lopsided (73-88 %), 2 really were (77 and 71 %). Never quote a pair from 40 games.
- The numbers above are for two careful bots. With the quick bot on both sides (one move deep, a stand-in for casual play) the 42 decks spread over 37-65 % instead of 45-55 %: simple decks (Novice, Swordsman, Merchant control) gain, tricky ones (Ninja, Thief, Returner) lose. So do not polish the careful numbers further; 45-55 % is enough.

## 2bp. What the other player may see (`apps/game-server/src/match.js`)
- `g.human1` is true on the server, so the engine writes both players' secrets into its log and events. Hiding is the server's work: `viewEvent` strips `id`, `uid`, `was` from `draw`, `forged`, `refine` of the other side; a log line made in the hand goes through `atForge` (own line for the owner, a line without a name for the other). A new event or log line about a hand card needs the same, and a line in `server.test.mjs`.
- AUTO can be switched off during any wait: ask `st.auto` again after every `await` on the player's side (`turns.test.mjs`).

## 2bq. Places in the painting (`classic/stage/boardToys.js`), quest badge and banner
- Each of the 12 places (four corners on every board) answers three ways: a tap (`INTACT`), a run of quick taps (`COMBO` + `EASTER`, forgotten after 2.2 s; the brazier turns its colour instead) and a tap in ruins (`BROKEN` + `<place>_b` in `fx/recipes.js toy()`). Show only, no Gold, nothing under `prefers-reduced-motion` but the sound
- A blown-out candle or a dyed flame is a piece of the painting laid over the painting (`patch`): shifted to clean wood, or `hue-rotate`. `settle(place)` takes it away; `wreck.js show()` calls it so nothing hangs over the ruins
- The quest preview (`stage/preview.js`) never covers the hand card it belongs to; the quest badge sits on the hero's left shoulder, off the minion row; the offline-art question is at the top of the screen (`#roPwaToast.top`)
- The loose lantern (all boards) and the pink Poring (Prontera) were taken off at the user's wish: do not bring them back. The skull (Endless Tower) and the ice crystal (Lugunica) stay; the Poring crew that mends things stays

## 2br. Presence (`classic/stage/aura.js`, `match/deeds.js`): show only, never awaited, so no turn is longer for it
- `S.lethal(refs)` with the enemy Hero in it turns on `.aura-lethal` (dark edges, trembling frame, `sfx.loom` at most every 2.6 s) and `wreck.stare` (the crew stops and looks). Only opacity and transform move
- `aura.hit()` in `playback.js`: a Hero with 60 %+ Health and at most 2 damage in this turn does not flinch (dust and one `…`); the enemy Hero says at most one line a turn (6+ damage, first time at 8 Health, your Legendary); a boss only growls; silent in the tutorial and during the last blow
- `aura.bow()`: your minions bow for 0.4 s after the 3rd job and after Jinwoo's Arise. All of it scales with `V.SPEED`; reduced motion keeps the edges and the words, no shaking, dust or bow
- Stamps on the result screen: OVERKILL (5+ below zero), UNTOUCHED (no Health lost), FORGED FINISHER (last blow by a card with `forged`), JOB 3. No Gold. `st.deeds` is saved with the match; an older save claims nothing

## 2bs. Walk-through as a player (27 Dec)
- My Collection / Deck Builder show EIGHT cards on every screen, phones too, as the reference game does: on `max-height:520px` the filters sit in the top bar and the classes in a rail on the left (`metaTheme.css`). Deck rows carry a strip of the card's picture. Hold a card (420 ms) = read it, tap = add it
- "tap" on a touch screen, "click" with a mouse (`isTouch()`); keyboard hints (Space) only without touch. The Journal's red dot means "new quests today, not looked at yet" (`journalSeen`), not "something is unfinished"
- Phone resource pills (`.res-badge`) are drawn in screen px (`--inv`), without label and pips; nothing a player must read may be under 9.5 px
- The first hints (`firstHints.js`) hide during the opening, behind a card preview and under an open hand, and say END TURN when nothing can be played

## 2bt. Phone: frames, sharpness, edges (from a player's screenshot, 27 Dec)
- Effect sheets go to the GPU in strips of 96 rows, one strip a frame (`gl.js send`); outside WebKit they are unpacked with `createImageBitmap` beside the page, on WebKit with `decode()`. Never `texImage2D` with a whole sheet: 150-550 ms on a phone
- A film (`stage/film.js`) starts at the sharpness this phone managed last time (`ro_film_q_v1`) and drops only when 10 of 14 frames are slow, never under `FILM_LOWEST`. Every card art used by a film needs an `HD` version (`tools/upscale_art.py`)
- The stage is 1600 units, a phone shows up to 2200: every dark or white sheet over the board needs `inset: -40px -640px` (`#plate`, `#veil`, `#stageShade`); the GPU canvas is widened by `resize()` (`u_half`)
- Between the two Heroes of a phone are 423 units: minion scale 1.24, rows at 290 / 498
- HD art (`hd.js`) is only for what is enlarged: films and Legendary cut-ins (a test asks for one for each). Measured 27 Dec: collection, inspect, mulligan and preview show the small file at 0.36-1.0x on phones and PCs up to 1440p, 1.24x at most on 4K, so do NOT upscale the other ~215 pictures (about 20 MB for nothing visible)
- Audit of 27 Dec: `aura.js` BEASTS (Brutes/Insects growl, other bosses speak); the low-Health word is spent only when heard; `deeds.js` reads the weapon in the hand from the snapshot; `clientHooks.mjs` lets the client tests run before Node 22.15; stage layers are `--z-*` in `:root` of classic.css; nothing on the table may pulse for ever by filter/box-shadow on phones (tested)
- A card shown large (`showReveal`, a tapped History tile) is built whole first: `painted(el)` in images.js waits for art AND frame, `#reveal.ready` paints it once unseen. A Hero Power is shown through `powerCard(pw, heroId, g)` (cardSkin.js): painted frame of its class, MVP frame for a boss, plate "Hero Power"
- Coin toss (`stage/intro.js` TOSS): 3.2 s, two faces (you / the enemy), three landings, up on its edge, then over; a tap skips it. The toss is real in a duel (`createGame({ first })`, chosen in match.js; `ro_qa_first` = 0/1 fixes it for QA); against a boss and in the lesson the player always starts (the owner's choice: bosses are balanced that way). Going first wins 58.1 % of duels between recommended decks (n 4903, 27 Dec)
- Save (`store/useGameStore.js`): a save that cannot be read is moved to `ro_duel_store_bad`, never written over; `ro_duel_store_prev` holds the last state of the day before and comes back by itself; `saveUnifiedStore` returns false when it could not write. The player is told by `ui/saveNotice.js`
- `errorLog.js`: the last 20 errors stay on the device (Settings > Copy error report). Ask a player for that text. `console.error('where', err)` is enough to log a caught error
- A match lets go of everything in `leave()`: a listener on window / document inside a match needs its `removeEventListener` in `S.destroy()` or `M.input.destroy()` (QA 21f counts them)
- CI: `.github/workflows/qa.yml` builds the test page (`qa/build-test.mjs`) and runs the three browser scripts and `npm test` on Node 20 and 22; the deploy waits for it. Other branches run it too and publish nothing
