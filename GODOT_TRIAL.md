# Stairbound: one scene in Godot, to decide whether to move

Decided 27 Dec 2026 with the owner. The web game (branch `stairbound`) stays as it is. Nothing here goes to `main`, nothing is released without a clear yes.
Answer in Thai, short, phone-sized. Show pictures or a clip first.

## What to build
A separate Godot 4 project in `godot-trial/` (branch `godot-trial`, made from `stairbound`). GDScript, Mobile renderer, landscape, 1600 x 900 stage, wide screens show more at the sides.
- Board Aldermere (`apps/web-client/public/assets/board_aldermere_pc.webp`), both Heroes in their brass arches: Barbazza (`ow/hd/hero_barbazza.webp`) against Maud (`ow/hd/hero_maud.webp`), Health badges, decks on their landings (`ui/board/deck_rest_aldermere.webp`, `cardback_stair.webp`), End Turn button.
- Six minions, only with our own new art (`public/assets/ow/`): Pitchfork Imp, Halo Moth, Crested Ridgebird against Beelzebub, Bell Wraith, Mimic. They can be tapped and can attack; numbers come out right, no other rules, no AI.
- One big move: Flambe for Everyone (`sk_fuga`, 7 Mana, 5 damage to ALL enemies). Blue and orange flame rolls over the whole enemy side. Our own idea: nothing out of an anime. Particles, a shader for the fire, light on the board, camera, sound from our own files.
- A frame meter like the web one: FPS, longest frame, p95 of the last 600 frames; a button that plays the big move ten times in a row and shows the p95 of that run.
- The same move on the web board, so that the two can be compared on one phone. Web: compile the shaders before the match starts, not when the move is played.

## What to hand over
An APK (debug-signed) for the owner's Android phone, a link or build of the web version, a clip of both, the size of each download.

## How to decide
Same phone, same move, ten times: looks side by side, p95 and longest frame. Up to 17 ms is smooth. Move only if Godot is clearly better.
A move would mean: rules 2,400 lines, screens and effects 12,200, styles 3,000 and all tests written again. Pictures, sounds and the 400 cards of data carry over. iPhone players would need a store app.

## Needed
Network access to `downloads.godotengine.org`, `github.com`, `release-assets.githubusercontent.com`, `objects.githubusercontent.com` (Godot and its export templates) and `dl.google.com` (Android build tools).
