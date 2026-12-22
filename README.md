# Salvoverse

A pixel-art, turn-based fleet-hunting game. Hide your fleet, hunt theirs, across fifteen worlds of boats, sea beasts, rockets, saucers, golems and aliens.

- **15 worlds**, each with its own grid shape (rings, diamonds, wrapping edges, asteroids), hazards (fog, currents, gravity wells), factions, fleets and boss.
- **35 captains** drawn as chibi pixel sprites, each with a power themed to their world (sonar, ink clouds, frost lines, torpedoes, tractor beams, warp shots, mines, decoys, cloaks…).
- **96 ship and creature designs** from 1 to 9 cells, plus 15 boss flagships with armoured cells.
- **Modes:** campaign (a duel and a boss in every world), quick match, the Gauntlet (boss after boss, harder each time), same-device play with a hide screen, and online 1v1 with a room code (the server keeps both fleets hidden and checks every shot).
- **Practice**: a sandbox with a cheat panel (any power, X-ray, free fire, god mode, undo, step the bot); nothing in it counts.
- **Final boards** after every match: both fleets in full (wrecks, ships still afloat glow gold, every shot, mines and decoys) with a summary per side. Online, the server sends the other fleet only once the match is over.
- **A refresh loses nothing:** a local match is kept after every shot and offered back; online play rejoins your seat. Invite a friend with a link (`#join=CODE`, shared or copied) or its QR code.
- A **sharp pixel RPG** look: navy panels with one thin gold edge, big readable pixel type, clear On/Off switches, layered pixel scenes per world, an illustrated world map, big chibi captains beside the grids, a guided tutorial, plain-word power cards and hazard explanations, and five speeds with their own timing settings.
- **See what is left:** both fleets are drawn large under their grids, with hits on your own ships and sunk ships crossed out.
- Works offline, on phones and PCs, with touch, mouse, keyboard or a controller. Every feature has its own settings.

All art is drawn in code. No outside assets, no accounts, no tracking.

## Run it locally

```
npm start          # http://127.0.0.1:8791
npm test           # node --test, no packages needed
```

See [PLAN.md](PLAN.md) for the rules, the design, what is next, and what publishing needs.

Fonts: Silkscreen and VT323 (SIL Open Font License, see `public/fonts`).
