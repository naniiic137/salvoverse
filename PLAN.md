# Salvoverse: the plan

> **TO DO NEXT (owner, 22/12/2026, from playing live 0.3.0 on his 1920×922 PC in Opera; "we're going to do them tomorrow"):**
> 1. **Captain names show "null"**: in the Captains gallery a locked captain shows a silhouette, "???", the lock text and the word **null** under it (should be a clean locked card: no "null", e.g. "Unknown captain" + its world). **DONE 22/12 (branch todo4):** the "null" was in the captain picker (Pick your captain / rival: a `null` in a `replaceChildren` list under the lock text); locked captains now show "Unknown captain" + "World N" / "From N. World" everywhere (gallery, picker, screen-reader labels no longer say the real name). `test/gallery.test.js` scans every spread list in `js/` for a bare null; a hidden-Chrome scan clicked every card in the gallery (captains + bosses) and the picker, plus 12 other screens: no "null"/"undefined"/"NaN" text left.
> 2. **Pieces are too small**: "I can't see what's left and what's not": make the remaining-fleet view big and clear (each ship drawn large, sunk vs afloat obvious, hits per ship). **DONE 22/12 (todo4):** a fleet panel under each grid (`js/fleetview.js`): every ship drawn with its own art at the biggest size that fits (`fleetLayout`; a boss flagship is drawn smaller instead of shrinking the rest), a red X on each hit cell of your ships, "2/4 hit" / "4 cells" / SUNK (red slash) under each, "4 of 6 afloat" next to each grid's name; enemy ships only say what you know (afloat or sunk). Checked at 1920×922, 1920×1080, 1366×768, 390×844, 360×640 (short phones: the key-hint row hides and Fire sits beside the log so it all fits; it overflowed there before).
> 3. **Gameplay feels a bit slow** (check Calm speed default, the shot beat, bot thinking time). **DONE 22/12 (todo4):** measured with `?demo=timing` (a real quick match, default settings): your tap → your log line 0.15 s, hand-over 1.17 s, the computer's shot 3.06 s, your next turn 3.82 s. Calm (still the default) retuned: hand-over 0.78 s, the computer's shot 2.06 s, your next turn 2.52 s (−34%); HIT!/MISS still 1 s. The old Calm is kept as **Relaxed**, a **Rapid** Speed was added (next turn ~0.65 s), and three new Play rows: Computer aim time, Hit and miss words, Pause between turns (each "Same as Speed" by default; `shotTimes` in explain.js, `test/timing.test.js`). Release note: bump VERSION; `js/fleetview.js` is in the service worker list.
> 4. **The Settings menu is bad**: redesign it properly. **DONE 22/12 (branch theme5):** the unlock card is one slim row; seven tabs joined to a navy panel; rows flow in two even columns with no holes (CSS columns, a heading never sits alone at a column bottom); each row is a short label + a big control; what a row does shows on one details line under the panel when you point at it, move to it or tap it (`detailsBar` in kit.js; the long descriptions are no longer printed in every row). Phones: one column, tabs in one sliding row.
> 5. **Practice screen: buttons overlap when you scroll a bit**: the world name banner ("BRINEWAKE SHALLOWS") and the "PRACTICE" title plate stack on top of each other at the top; "Practice never counts…" text floats on the clouds. **DONE 22/12 (theme5):** once a page scrolls, the top bar becomes a solid strip (Back + title plate never stack on the stage); the world blurb sits on a strip; practice fits 1920×922 down to 1280×720 with no page scroll (only the options panel scrolls if a world has many hazards); the You tab lists your power as a row; the note is gone (the details line explains each option).
> 6. **Text is too small**: e.g. the ◀ 8×8 ▶ stepper value is tiny; check every small label. **DONE 22/12 (theme5):** one type scale (VT323 in normal case for all text: 20/22/24/28/34 px, 22–36 px on a PC ≥ 1500 px wide, 18–28 px on phones, bigger with Bigger text; Silkscreen 24 px only for screen titles and plates). Stepper values 28 px in a 270 px control with 34 px arrow buttons. No text under 18 px anywhere (`test/theme.test.js`; `scripts/fit.mjs` measures it on every screen).
> 7. **The title screen can scroll** on his 1920×922 window (a scroll bar shows): it must fit exactly with no scroll. **DONE 22/12 (theme5):** the title is a three-row grid sized to the window (logo scales with the height); checked with no scroll at 1920×922, 1920×1080, 1366×768, 1280×720, 390×844 and 360×640 (`SV_FIT=1 npm test` runs that check in a hidden Chrome).
> 8. **Menus are a mess, the text is weird, the toggles are weird, and the theme itself is bad** (his screenshot: the "RULES: CAMPAIGN" popup over the world map — two columns of rows with tiny all-caps pixel labels, long grey descriptions, ◀ 1 ▶ steppers with tiny values, ON/OFF toggles drawn as a small green/beige block with a yellow square, uneven heights and an empty gap in the right column, a lone DONE button). Rethink the whole UI theme, not just patch it: readable type (bigger, not all-caps everywhere, a body font that reads well), clear real-looking switches and steppers, consistent rows without holes, fewer words on screen (details on demand), and one coherent, nicer visual style across every menu, popup and screen. Ask the owner which direction before rebuilding (show 2–3 options). **DONE 22/12 (theme5), the owner chose "Sharp pixel RPG, done right":** dark navy panels with one thin gold edge (a single 9-slice frame in kit.js, `edgeFrame`; cards in a quieter slate edge, red/teal for danger and you); flat navy buttons with a gold edge on hover/focus, gold for the main action; pixel switches that slide (knob left = Off on dark, knob right = On on green, the word inside); big steppers (◀ value ▶ in a well); rows all the same height with a thin line; fewer words (short labels, details on the details line or a ? tip); every screen uses it (title, main menu, settings, rules sheet in three columns with Done beside the details line, setup screens and versus stage, practice + cheat panel, gallery, fleet editor, world map card, battle frames, fleet panels, pause, results, captain text boxes, toasts, online lobby). The game board, ship art, captains and world scenes are unchanged.

> **Released 22/12/2026: 0.4.0 (new look, big fleet panels, faster turns; owner to-do 1-8 done).**
>
> **Status (21/12/2026): version 0.3.0 (the polish round from playing 0.2.0 live, branch `polish3`) is built and tested on the PC. Not pushed or deployed** (0.2.0 is the live one; see section 8 for a release).
>
> **0.3 in short (owner's feedback from playing 0.2.0 on a 1920×1080 PC):**
> - **Turn ribbon** above the grids (never over a cell): a pixel ribbon with swallowtail ends, the captain's little portrait, a readable line inside, shots left, an online turn countdown; it slides in when the turn changes. The big banner over the grids is gone.
> - **Battle log**: whole lines only (the box is a whole number of lines tall and grows into spare room, 2 to 7 lines), lines wrap instead of being cut, newest on top with a marker, older lines scroll inside.
> - **Speed** (`scripts/perf.mjs` measures every thread in hidden Chrome): grids draw only when something changed (still water and labels painted once into their own picture, ambient motion 8 a second, `frameKey` in board.js), captains and power diagrams repaint only on a new pose or step, the background runs at 12 fps (gentle) / 2 fps (battle) / 30 fps (lively), the world map paints its still parts once and animates at 10 fps, no CSS filters on the grid frames (the dimming is a plain dark layer), grid canvases at most 2× the CSS size, shades remembered. At 1920×1080 a battle went from ~39% GPU-process + 14% page work to ~9% + 5% idle (4× CPU throttle: 66% → 17% page work); the title 23% → 4% GPU; the map 40% → 10%. No long tasks before or after.
> - **Results**: no score table; each captain's own numbers under them (shots, hits, aim, powers used, ships sunk), the other side far left and you far right (as in battle), both final boards right under the title, buttons below. **Back works** (it got the click event as an argument; campaignScreen read it as a world number) and Esc / controller B press it too.
> - **Visual setup screens** (`js/setup.js`): the world as a picture (every world below as a small picture), both captains as big portraits with power cards on a versus stage (other side left, you right), a captain picker with portraits (not-met captains as silhouettes). Quick match, Same device, the Gauntlet (your captain against the first boss, the bosses in order), Practice (World / You / Opponent / Cheats tabs) and the online lobby (code and invite beside the world and both players) all use it. Settings: seven short tabs, two columns on a PC. Fleet editor: one world's ships at a time as cards.
> - **Game rules everywhere** (`js/rulespanel.js`): every mode's start screen (quick, same device, Gauntlet, campaign world card, online host) has the same chips ("2 shots a turn · Powers on · Ships may touch · Hazards on · You start · Normal bot…") and an Edit rules sheet (shots, extra shot, powers, charge, touching, hazards, who starts, bot level and speed, campaign difficulty, boss tier and phases, fleet preset or my fleet, hide screen, online turn timer). The pause menu shows the match's rules, locked. Online: the guest sees the host's rules (locked) before pressing Ready; the server refuses any change once the match is on. **Turn timer** (online, 30/60/90 s a shot, `rules.timer`): the server keeps the deadline, wakes at it (Durable Object alarm) and fires a random shot for the seat whose turn it is (`timeoutShot` in rooms/src/room.js, tested); players see a countdown.
> - **Captains gallery** (main menu, `js/gallery.js`): every captain and boss with a big animated portrait, world, faction, quote and power card (sentence, animated diagram, charge cost); filters by world, faction and power type; not-met ones as silhouettes; Unlock everything shortcut.
> - **Glyphs**: the pixel fonts have no arrows (← ↑ ▶ ▼ showed as empty boxes): arrows, pointers, key caps and the d-pad are drawn icons now; ligatures are off everywhere; `test/glyphs.test.js` reads both fonts' character maps (WOFF2 + Node's brotli, `test/fontcmap.js`) and checks every UI string.
> - **World map**: bigger island and planet pictures (locked ones greyed with a padlock), gold/grey number badges, one small boss pennant (a crown once beaten), a ship with a YOU tag, and the chosen world's parchment card docked inside the map's frame.
> - **Unlock everything**: a big card with a key at the top of every Settings tab, plus buttons on the gallery and the world map (still asks first, still reversible, progress kept).
> - **Full control over a match** (owner, round 3; quick match, same device, online host, practice): grid size (the world's own, or its layout on 8×8 / 10×10 / 12×12 / 14×14: `<id>@<n>` worlds in data/worlds.js, rocks and wells stay single cells), scenery from any world, fleet from any world (or my own), number of ships, biggest ship, odd shapes on/off, currents / wells / fog one by one, each side's power (own, random, any captain's). Picked from pictures in the Edit rules sheet, shown as chips, locked for the online guest. Fleets are cut to the rules and the grid by `shapeFleet` (rules.js); the room server makes the same cut and refuses settings that leave no ship. The host's saved Online rules go to a new room at once. Campaign keeps its world rules (a "Custom campaign rules" switch is still open).
> - **Powers worth using at 1 shot a turn**: using any power never costs a shot (every power card says so). A mine hit ends the shooter's turn and shows the mine's owner one of the shooter's ship parts; mines top up to 3 (no pile-up). Sinking a decoy ends the shooter's turn, costs them their next turn and shows a ship part (decoys cost 2, rest 1). Repairs mend one more hole per 2 extra enemy shots. Cloaks rest 3 turns (at several shots they could stay up for good). Simulation (hard vs hard, 400 games a power, 4 worlds): 1 shot mines 27–33% → 47–48%, decoys 11–22% → 34–43%; 3 shots cloaks 82–100% → 48–57%, repairs 21–34% → 60–65%, mines 66–72% → 54–60%. No power at all: 15% (1 shot).
> - **Title**: Captains moved into the small row (How to play · Captains · Fleet · Settings) so the title fits 360×640 and 390×844 without scrolling; the tagline sits on a dark plate.
>
> **0.2 in short:** a drawn pixel UI kit (`js/kit.js`: wooden/brass 9-slice frames, chunky buttons with a ▶ cursor, a 5×7 bitmap font, pixel icons, the captain's RPG text box, power cards with animated diagrams, segmented meters, key caps), layered pixel scenes per world (`js/scenes.js`: lively on the title and map, calm and dimmed in battle; Background motion Still / Gentle / Lively), an illustrated world map with a sailing ship marker, new top-down ship art (`js/shipart.js`: hulls with decks, masts, cabins; subs, rockets, saucers, golems, creatures with eyes; damage, smoke, wrecks), big captains beside their grids (enemy left, you right) who cheer, flinch and get angry, a calm Speed (each shot: aim → splash/blast → a word over the cell → a log line; the computer's turn is announced and its crosshair shown on your grid), plain-word power cards and results (`js/explain.js`), hazards explained on first sight plus a legend (? button), a guided tutorial, one new idea per early world, Practice (a sandbox with a cheat panel, `js/practice.js`), and smarter bots (shape-aware probability map, smart powers, placement that learns where you shoot).

## 1. What it is

A pixel-art, turn-based fleet-hunting game: both sides hide a fleet on a grid and take turns firing at the other side's hidden grid; sink everything to win. Its own name, its own worlds, captains, ships, creatures and art (all drawn in code). No outside assets, no outside network calls, works offline, phone and PC, touch / mouse / keyboard / controller.

## 2. What is in 0.1

| | Count | Notes |
| --- | --- | --- |
| Worlds | **15** | each with its own grid shape, palette, moving backdrop, hazards, factions, captains, fleets, powers and boss |
| Captains | **35** | 2 per world (4 on the two war worlds, both sides), chibi pixel sprites drawn in code, idle blink + bob |
| Captain powers | **35** | one per captain, themed to the world, built on 12 mechanics |
| Ship / creature designs | **96** (+15 boss flagships) | 1 to 9 cells, lines, L, T, plus, U, Z, rings, stairs, pyramids; 16 art styles |
| Bosses | **15** | one per world, own sprite, taunt, flagship (10–16 cells, armoured cells), escorts and tricks |
| Modes | 5 | Campaign, Quick match, Gauntlet (boss rush), Same device (hide screen), Online 1v1 |
| Tests | **70** | `npm test` (node --test, no packages) |

### Worlds (in campaign order)

| # | World | Factions | Grid | Hazards | AI |
| --- | --- | --- | --- | --- | --- |
| 1 | Brinewake Shallows | Harbour Guild | 8×8 | – | Easy |
| 2 | Kelpmarrow Reef | The Reefkin (sea creatures) | 9×9 | rocks | Easy |
| 3 | Gullspire Isles | Gullspire Corsairs | 10×10 | islands | Easy |
| 4 | Frostmere Floe | The Rimeborn (ice folk) | 10×10 | fog, ice holes | Normal |
| 5 | Tidewrack Narrows | Brass Depths (divers, subs) | 11×9 | two currents | Normal |
| 6 | Cindervault Sea | Magma Clans (golems, fire barges) | 10×10 octagon | rocks | Normal |
| 7 | Glasswater Mirage | Glass Merchants | 11×11 diamond | – | Normal |
| 8 | Lamplight Reach | The Admiralty | 12×12 | rocks | Hard |
| 9 | Orbit Lattice | Lattice Automata (robots) | 10×10 | wrapping edges | Hard |
| 10 | Shardbelt | Belt Miners **vs** Rockgnawers (humans vs aliens) | 11×11 | asteroids | Hard |
| 11 | Nebula Hush | The Hushlings (saucers) | 11×10 | fog | Hard |
| 12 | Driftcoil Stream | Comet Riders (rockets) | 12×10 | currents up and down | Hard |
| 13 | Wellspring Singularity | The Void Choir | 12×12 | gravity wells | Brutal |
| 14 | Halo Ring | Ring Builders (crystal folk) | 12×12 ring | hollow core | Brutal |
| 15 | Hivecrown Void | Star Legion **vs** The Hive | 12×12 | wrap + fog + asteroids | Brutal |

### Rules in short

- Ships may lie across wrapping edges; never on rocks, wells or holes. Optional gap rule (ships may not touch).
- Shots a turn: 1, 2, 3 or "fleet" (one per ship afloat, up to 5). Optional extra shot on a hit. Who starts: you / them / coin flip.
- **Hazards:** a miss on a current drifts one cell on and lands again; a miss two cells from a gravity well is pulled in one cell and lands again; fog fades your old misses from your chart (you still can't fire there twice). Hazards can be switched off.
- **Powers:** charge from firing (+1), landing hits (+1 more) and taking hits (+1). Full bar → one use a turn, then it rests 1–2 turns (no charging while resting). Charge speed slow / normal / fast; powers can be switched off.
  Mechanics: reveal (3×3, line, row, diamond), fire (plus, X, 2×2, ring, line of 3/5, every other cell of a row), torpedo (runs from the edge to the first thing), count (unhit ship cells in a row/column), chain (spark jumps to touching ship cells), warp (through cloaks and armour), random shots, extra shots, decoy hull, repair, cloak (2 enemy turns), mines (a shot on one ends that turn).
- **Bosses:** sink the flagship to win (armoured cells take 2 hits; the escorts guard it but need not be sunk), regrowing cells (never while you hit the flagship the turn before), hatching small ships (up to 4), moving an untouched escort in phase 2, phase 2 at half flagship damage (+1 shot a turn), and a big power announced a turn ahead with its target cells marked red on your grid.
- **Boss tiers:** each boss win raises the tier (when scaling is on). Higher tiers: smarter AI (a step every 4 tiers), more escorts (the boss's smallest kind), a faster big power, faster healing/hatching, armoured escort bows from tier 4, and only on the Gauntlet's later laps +1 shot (tier 16) / +2 (tier 26). Balance checked by simulation (21/12): a checkerboard-and-chase player beats most campaign bosses at their campaign tier 60–100% of the time (Glasswater, Nebula and Halo are the hard ones: 10–45%), a probability-map player 50–100%. Gauntlet: boss after boss, one tier up each, a new hit-marker style every 3 bosses.
- **AI:** easy (random + some chasing), normal (checkerboard spaced by the smallest ship left, then follows lines of hits), hard (probability map over every placement of every remaining shape in every rotation and flip, respecting holes, rocks, wrap, gap rule, armour, scans and counts; chases with the placements through the open hits; good power use, a little "human"), brutal (best cell always, sampled whole-fleet chase, parity, currents/wells bonus, best power use). Hard and brutal also place their fleet away from where you shot in earlier games this session (`aiPlace` / `recordShots`). The AI and the bosses only ever read `viewFor()`: what they learned by firing. Tested: two different hidden fleets with the same knowledge get the same move.

### Settings (FULL CONTROL)

Game: sound, volume, vibration, theme (device/dark/light), animations (full/less/off), animation speed, hit marker style (colour-blind safe default, 7 more unlock in the Gauntlet), grid labels, bigger text, background motion (still/gentle/lively), screen filter (scan lines), big captains in battle, Speed (calm default/normal/fast), confirm shots, computer speed, hints, offer the tutorial, text speed, controls bar, swipe between grids, show my fleet on their turn, controller rumble, hide screen (same device), only this world's captains (campaign, on by default), campaign difficulty (easier / planned / harder), unlock everything, boss fights (every world / every 2nd / last only / never), bosses get harder, starting tier, boss phases, boss warnings, wipe progress.
Rules per mode (campaign, quick, same device, online, gauntlet each keep their own): shots a turn, extra shot on hit, captain powers, power charge, ships may touch, world hazards, who starts; Quick: computer level; Quick / Same device / Online: faction fleet or "my fleet" from the fleet editor.

### Controls

Touch / mouse: tap. Phone: one grid at a time, tabs or swipe to switch, 44 px+ targets. Keyboard: arrows, Enter/Space fire, P power, R turn, Tab switch grid, Esc pause / back, placement R rotate, F flip, A auto, N next ship. Controller: d-pad / stick, A fire, X power, Y turn, LB/RB switch grid, Start pause, B back; menus move with the d-pad.

### Added in the 0.2 test round (21/12)

- **Final boards** on every result screen (`finalView` in main.js, `finalBoards()` in rules.js): both grids, every ship (sunk = wreck, still afloat = gold glow), all shots, mines, decoys, a summary per side. `viewFor()` carries `final` only when the match is over, so the room server sends the other fleet only then; when a player leaves mid-battle, the one who stays wins and gets that final state.
- **Matches survive a refresh** (Settings › Keep matches after a refresh, on): local matches (campaign, boss, Gauntlet, quick, same device, practice; not the tutorial) are saved to `salvoverse.match` after every shot and offered back at start (Continue / New game). Online keeps the room code and seat token in sessionStorage (this tab only) and rejoins by itself.
- **Invite links:** `https://<site>/#join=CODE` (a fragment: the code never reaches a server log), a big Share invite link button (share sheet on phones, copy on PCs), the link in a box, and a QR code drawn in code (`js/qr.js`).
- **Power balance** (21/12, simulation: hard vs hard, every power against every other on 4 worlds, both seats, 26,628 games): attack and scan powers cost more (e.g. Fishfinder 5→11, Event Horizon 7→16, Prism Glimpse 6→15), cloaks 5/2→2/1, Warp Shot 3→1, Arc Relay 6→4, mines and Lens Count 1, repairs 2. 26 powers now win 45–57% against the field (before 12–83%). Mines, decoys, repairs and cloaks were reworked in 0.3 (see the top); Lens Count ~45%; at the normal bot level reveal powers come out low and fire powers high.
- The tutorial's scripted opponent stops aiming at your ships once half of them are down, so a learner always wins (real bots never see your fleet).

## 3. Online 1v1 (rooms/)

- A Worker (`salvoverse-rooms`) with one Durable Object per 5-letter room code (SQLite-backed DO, free plan, hibernating sockets, ping auto-answers, no logs). **The Worker has no public address at all** (`workers_dev: false`, no routes, no preview links).
- Players only ever talk to the game's own site: `wss://salvoverse.pages.dev/rooms/new` (make a room) and `wss://salvoverse.pages.dev/rooms/CODE` (join; `?seat=TOKEN` to come back). A **Pages Function**, `functions/rooms/[[path]].js` (the logic is in `rooms/src/front.js`), checks the origin, limits tries per address (in memory only), and hands the socket to the room's Durable Object through the `ROOMS` Durable Object binding in the root `wrangler.jsonc` (`script_name: "salvoverse-rooms"`). The page's CSP is `connect-src 'self'`.
- **The server runs the match** with the same `public/js/rules.js` (wrangler bundles it). Both fleets stay on the server; every placement, shot and power is checked there; each player is only sent `viewFor(their seat)` plus their own private event details. Nobody can read the other fleet from the browser.
- Flow: create (host gets a code) → join → host picks world, rules and (optionally) a custom fleet → both Ready → each picks a captain and places → server checks and starts → shots → result, score kept in the room → Rematch.
- Reconnect: a dropped player keeps the seat for 45 s and gets the battle state again. Leaving mid-battle gives the other side the win. Empty rooms are wiped after 20 minutes. No accounts, nothing stored after the room ends; only an optional 16-character nickname. Rate limit per socket; messages over 4 KB refused; only the live site and 127.0.0.1/localhost may connect.
- The page finds the rooms from its own address (`serverFor()` in `public/js/net.js`), so there is nothing to fill in when publishing. A saved copy (file://) says online play needs the website. Local test: `cd rooms && npx wrangler dev --ip 127.0.0.1 --port 8787`, then from the repo root `npx wrangler pages dev public --ip 127.0.0.1 --port 8791` (it finds the dev Worker's Room objects) and open `http://127.0.0.1:8791`. (`npm start` serves the game without rooms: Online then says it can't reach the room server.)

## 4. Files

```
public/            the whole game (served as it is)
  index.html  css/style.css  sw.js  manifest.webmanifest  _headers  icons  fonts/ (Silkscreen, VT323, OFL)
  js/main.js       screens and how they connect
  js/rules.js      the rules (no screen, no network): grid, shapes, placing, firing, powers, bosses, views
  js/ai.js         the computer captains
  js/boss.js       boss tiers, the Gauntlet, rewards
  js/board.js      one grid on screen (canvas): markers, aiming, animations, taps and swipes
  js/sprites.js    the chibi captains (pixel buffers) and colour helpers
  js/shipart.js    ships and creatures on the grid   js/scenes.js  layered world scenes
  js/kit.js        the pixel UI kit (frames, buttons, font, icons, text box, power cards, meters)
  js/explain.js    every explanation: power cards, hazards, tutorial steps, results
  js/practice.js   Practice and its cheat panel   js/aim.js  online live aim (throttle, glide, fade)
  js/setup.js      the visual setup pieces: world pictures, the versus stage, the captain picker
  js/rulespanel.js the shared Game rules chips and Edit rules sheet   js/gallery.js  the Captains gallery
  js/settings.js   every setting + per-mode rules, with descriptions
  js/progress.js   campaign progress, unlocks, saved fleet (localStorage, try/catch)
  js/audio.js      WebAudio blips   js/ui.js  small helpers + controller   js/net.js  online link
  js/demo.js       ready-made scenes for screenshots (?demo=battle&world=orbit&theme=light)
  js/data/         worlds, captains, ships, powers, bosses
rooms/             the online Worker (src/index.js: the Room object, src/room.js: the rules of a room, src/front.js: the door) + wrangler.jsonc
functions/rooms/   the Pages Function at /rooms/* (the door to the rooms, on the game's own site)
scripts/serve.mjs  local server with the real headers (npm start → http://127.0.0.1:8791)
scripts/shots.mjs  hidden-Chrome screenshots at phone/PC sizes (no packages)
scripts/perf.mjs   hidden-Chrome frame timing and per-thread load (name=query@WxH:ms%cpuThrottle; BREAKDOWN=1)
scripts/fit.mjs    hidden-Chrome layout check of screens (name=query@WxH:ms; --shots folder): page scroll, smallest text per font, cut text, overlapping controls
scripts/icons.mjs  makes the icons
test/              node --test
```

## 5. Checks done for 0.1

- `npm test`: 70 tests (content completeness per world, shapes, placing incl. holes/rocks/wrap/gap rule, every power mechanic, fog/currents/gravity, win, views hide the enemy, AI fairness and finishing every world at every level, boss armour/phases/regen/spawn/move/warnings/scaling/Gauntlet/rewards, room server incl. hidden fleets, cheating attempts, reconnect, leave, wipe, rate limit, browser link reconnect, settings and progress cleaning, offline file list, no inline code, no outside addresses).
- Hidden headless Chrome screenshots at 390×844 (phone, touch) and 1280×800 (PC), dark and light: title, campaign, world card, captains, placement, quick-match battle, boss intro, boss battle, results, settings, fleet editor, how to play, online, and click-through flows for quick match and same-device play (with the hide screen). No horizontal overflow, no console errors.

## 6. Next (not in 0.1)

1. Publish (section 8), then test online on two real phones.
2. Music (optional, off by default) and more sound variety per world.
3. More captain art detail: per-captain hand-tuned pixels for the boss sprites (bigger, 32×48), death/victory poses on results.
4. Ship art: hand-placed details per design (cabins, guns, tentacles) instead of per-look patterns; sunk animation that breaks the hull apart.
5. Campaign extras: stars per world (shots used, no ship lost), world intro cards, a drawn world map path.
6. Cosmetics shop for Gauntlet rewards: grid themes, captain palette swaps.
7. Online: spectate link, turn timer option, emoji reactions, best-of-3 matches.
8. Boss variety: second boss power per boss, a "final boss" that uses two worlds' hazards.
9. Fleet editor: name and save several fleets; share a fleet as a code.
10. Tutorial match on world 1 with pointers.
11. Accessibility: screen-reader descriptions of the grid (cell-by-cell announcer).

## 7. Rules for working on it

Plain files, no build step, no npm packages. Bump `VERSION` in `public/js/version.js`, `package.json` and `public/sw.js` with every release (a test checks the first two match). Add every new js file to `FILES` in `sw.js` (a test checks). No inline scripts/styles (strict CSP). Tests: `npm test` (concurrency 2). Screenshots: `npm start` in one shell, then `node scripts/shots.mjs <folder> name=demo=battle@390x844:6000`.

## 8. What the release needs (not done here)

1. **Worker first:** `salvoverse-rooms` (folder `rooms/`): `npx wrangler deploy` from `rooms/` with `CLOUDFLARE_ACCOUNT_ID` set. Suggested account: the **main** account (it uses no cron trigger, only a Durable Object). It creates the `Room` Durable Object class (migration `v1`, SQLite). `workers_dev` is `false` and there are no routes: the Worker gets **no public address**.
2. Nothing to fill in: the page connects to `/rooms/...` on its own site.
3. `public/_headers` already allows only `connect-src 'self'` (no other address).
4. **Then the Pages** project **`salvoverse`** on the same account: `npx wrangler pages deploy public --project-name salvoverse --branch main` from the repo root (the root `wrangler.jsonc` carries the `ROOMS` Durable Object binding to `salvoverse-rooms`, and `functions/` is deployed with it). Check in the dashboard that the binding shows under the Pages project's settings. The rooms only accept sockets from `https://salvoverse.pages.dev` (and the PC); if the Pages name changes, change `originOk` in `rooms/src/room.js` too (and its test).
5. Bump `salvoverse-v1` in `sw.js` if anything changes after the first deploy.
6. GitHub repo: not created yet (the folder is a local git repo with commits).
