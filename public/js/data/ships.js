// Every hull, beast, rocket and creature in Salvoverse. Each world has its own set.
// Shapes are drawn as text: '#' is a cell, '.' is empty, rows are split by '/'.
// look: how sprites.js draws it (hull, sub, beast, shell, ice, golem, barge, glass,
// fort, robot, rocket, saucer, alien, crystal, void, hive). hue: its main colour.
// boss: a boss flagship (only bosses sail these; not in the fleet editor).
// All names and shapes here are made up for this game.

/** Turns '##./.##' into [[x, y], ...], sorted row by row. */
export function parseShape(art) {
  const cells = [];
  art.split('/').forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') cells.push([x, y]); }));
  return cells;
}

const S = (world, id, name, look, art, hue, blurb, extra = {}) => {
  const cells = parseShape(art);
  return { id, world, name, look, art, hue, blurb, cells, size: cells.length, boss: false, ...extra };
};
const B = (world, id, name, look, art, hue, blurb, armor) => S(world, id, name, look, art, hue, blurb, { boss: true, armor });

export const SHIPS = [
  // Brinewake Shallows: the Harbour Guild's fishing boats
  S('brinewake', 'bobber', 'Bell Buoy', 'hull', '#', 45, 'A lonely float with a bell on top.'),
  S('brinewake', 'reedskiff', 'Reed Skiff', 'hull', '##', 30, 'Two planks and a hopeful sail.'),
  S('brinewake', 'gulldinghy', 'Gull Dinghy', 'hull', '##', 200, 'The gulls own it; the crew rents.'),
  S('brinewake', 'terncutter', 'Tern Cutter', 'hull', '###', 10, 'Lean and sharp at the bow.'),
  S('brinewake', 'netjunk', 'Net Junk', 'hull', '##/#.', 330, 'Bent round the reef it once hit.'),
  S('brinewake', 'lanternketch', 'Lantern Ketch', 'hull', '####', 50, 'Lamps from bow to stern.'),
  // Kelpmarrow Reef: the Reefkin, creatures of the deep
  S('kelpmarrow', 'clamlet', 'Clamlet', 'shell', '#', 330, 'Snaps shut when you look at it.'),
  S('kelpmarrow', 'eelpair', 'Twin Eels', 'beast', '##', 140, 'Two eels, one bad mood.'),
  S('kelpmarrow', 'urchin', 'Urchin Knot', 'beast', '#./##', 280, 'Spines in every direction.'),
  S('kelpmarrow', 'shelltortle', 'Shell Turtle', 'shell', '##/##', 110, 'Older than the reef itself.'),
  S('kelpmarrow', 'seahorse', 'Kelp Steed', 'beast', '#./##/#.', 60, 'Proud, curly and fast.'),
  S('kelpmarrow', 'coralcastle', 'Coral Castle', 'shell', '.#./###', 10, 'A living fort of pink stone.'),
  S('kelpmarrow', 'longeel', 'Moray Line', 'beast', '#####', 150, 'Five cells of teeth.'),
  // Gullspire Isles: the Corsairs
  S('gullspire', 'powderkeg', 'Powder Keg', 'barge', '#', 25, 'Do not light. Please.'),
  S('gullspire', 'jollysloop', 'Jolly Sloop', 'hull', '##', 0, 'Quick, cheeky, black-sailed.'),
  S('gullspire', 'cannonraft', 'Cannon Raft', 'barge', '##/.#', 35, 'A cannon and three angry planks.'),
  S('gullspire', 'saltjaw', 'Saltjaw Brig', 'hull', '##./.##', 355, 'Zig-zags out of habit.'),
  S('gullspire', 'squarebarge', 'Loot Barge', 'barge', '##/##', 40, 'Slow, square and full of gold.'),
  S('gullspire', 'anchorgalleon', 'Anchor Galleon', 'hull', '#.../####', 30, 'Its anchor is half the ship.'),
  S('gullspire', 'harpoon', 'Harpoon Frigate', 'hull', '###/.#./.#.', 5, 'Points its long gun at you.'),
  // Frostmere Floe: the Rimeborn ice folk
  S('frostmere', 'snowball', 'Snowcap Floe', 'ice', '#', 200, 'A tiny iceberg with a flag.'),
  S('frostmere', 'sealpup', 'Seal Sled', 'beast', '##', 210, 'Pulled by a very happy seal.'),
  S('frostmere', 'iglookeep', 'Igloo Keep', 'fort', '##/##', 195, 'A round fort of packed snow.'),
  S('frostmere', 'walrus', 'Tusk Walrus', 'beast', '###/.#.', 30, 'Tusks first, questions never.'),
  S('frostmere', 'icebreaker', 'Rime Icebreaker', 'ice', '####/.##.', 205, 'Cracks the floe like bread.'),
  S('frostmere', 'frostwhale', 'Frost Whale', 'beast', '#..#/####', 220, 'Sleeps under the ice, wakes angry.'),
  // Tidewrack Narrows: the Brass Depths submariners
  S('tidewrack', 'buoymine', 'Brass Float', 'sub', '#', 45, 'A floating eye on a long chain.'),
  S('tidewrack', 'minisub', 'Pocket Sub', 'sub', '##', 40, 'Two crew, one periscope.'),
  S('tidewrack', 'divingbell', 'Diving Bell', 'sub', '#./##/#.', 35, 'A bell with a crew inside.'),
  S('tidewrack', 'torpedoboat', 'Torpedo Runner', 'sub', '###', 50, 'All engine, no armour.'),
  S('tidewrack', 'brasssub', 'Brass Leviathan', 'sub', '#####', 38, 'Rivets, steam and patience.'),
  S('tidewrack', 'krakenbait', 'Kraken Lure', 'beast', '#.#/###', 290, 'Two arms up, waiting.'),
  S('tidewrack', 'reefserpent', 'Narrows Serpent', 'beast', '##.../.###./...##', 160, 'Rides the current for fun.'),
  // Cindervault Sea: the Magma clans
  S('cindervault', 'ember', 'Ember Imp', 'golem', '#', 15, 'A spark with legs.'),
  S('cindervault', 'slagboat', 'Slag Boat', 'barge', '##', 20, 'Floats on lava. Mostly.'),
  S('cindervault', 'firebarge', 'Fire Barge', 'barge', '###/#..', 10, 'Carries coals to the front.'),
  S('cindervault', 'magmagolem', 'Magma Golem', 'golem', '.#./###/.#.', 8, 'Walks on the sea floor of fire.'),
  S('cindervault', 'slagtower', 'Slag Tower', 'fort', '#./##/##', 25, 'Drips as it floats.'),
  S('cindervault', 'cinderwyrm', 'Cinder Wyrm', 'golem', '###/###', 0, 'A coiled fire beast.'),
  // Glasswater Mirage: the Glass merchants and mirage spirits
  S('glasswater', 'prism', 'Prism Mote', 'glass', '#', 290, 'Splits light into seven colours.'),
  S('glasswater', 'gondola', 'Glass Gondola', 'glass', '###', 300, 'See-through and proud of it.'),
  S('glasswater', 'mirageserpent', 'Mirage Serpent', 'glass', '##./.##', 320, 'Is it there? It is there.'),
  S('glasswater', 'lensbarge', 'Lens Barge', 'glass', '##/##', 270, 'Focuses the sun on enemies.'),
  S('glasswater', 'shardcutter', 'Shard Cutter', 'glass', '###/.#./.#.', 250, 'Slices the still water clean.'),
  // Lamplight Reach: the Admiralty navy
  S('lighthouse', 'pilotboat', 'Pilot Launch', 'hull', '##', 215, 'Shows the big ships the way.'),
  S('lighthouse', 'mistral', 'Mistral Clipper', 'hull', '#####', 215, 'Five sails, one wind.'),
  S('lighthouse', 'ironkettle', 'Stormkettle Ironclad', 'hull', '####/.##.', 225, 'Steams like a pot on the boil.'),
  S('lighthouse', 'abyssdread', 'Admiralty Dreadnought', 'hull', '#######', 230, 'Seven cells of iron and spite.'),
  S('lighthouse', 'lampfort', 'Lamp Fortress', 'fort', '###/#.#/###', 45, 'A ring of walls round a lamp.'),
  S('lighthouse', 'crownwake', 'Crownwake Flagship', 'hull', '#####/.###./..#..', 48, 'The admiral\'s floating palace.'),
  // Orbit Lattice: the Lattice Automata (robots)
  S('orbit', 'bolt', 'Bolt Bit', 'robot', '#', 190, 'A loose bolt that learned to think.'),
  S('orbit', 'blinkdrone', 'Blink Drone', 'robot', '##', 180, 'Here, there, here again.'),
  S('orbit', 'gearwalker', 'Gear Walker', 'robot', '#.#/###', 200, 'Two legs, one cog for a heart.'),
  S('orbit', 'orbitprobe', 'Orbit Probe', 'robot', '##/##', 230, 'Square, patient, always watching.'),
  S('orbit', 'pulsarlance', 'Pulsar Lance', 'rocket', '#####', 175, 'A long gun with a pilot inside.'),
  S('orbit', 'cogstation', 'Cog Station', 'robot', '.#./###/.#.', 210, 'Turns, clicks, computes.'),
  // Shardbelt: Belt Miners (humans) against the Rockgnawers (aliens)
  S('shardbelt', 'minecart', 'Ore Hopper', 'rocket', '##', 30, 'A mining cart with rockets on.'),
  S('shardbelt', 'drillrocket', 'Drill Rocket', 'rocket', '####', 20, 'Points the drill at you.'),
  S('shardbelt', 'minerbase', 'Mining Rig', 'fort', '###/#..', 40, 'Half base, half shovel.'),
  S('shardbelt', 'haulership', 'Rock Hauler', 'rocket', '#####/.#...', 35, 'Pulls asteroids home.'),
  S('shardbelt', 'gnawmite', 'Gnaw Mite', 'alien', '##', 100, 'Chews rock for breakfast.'),
  S('shardbelt', 'rockgnawer', 'Rockgnawer', 'alien', '.#./###', 90, 'All jaw, no manners.'),
  S('shardbelt', 'cometshard', 'Comet Shard', 'alien', '##./.##', 120, 'Broken off a comet, then hungry.'),
  S('shardbelt', 'gnawqueen', 'Gnaw Matron', 'alien', '#..#/####', 80, 'Two claws, no mercy.'),
  // Nebula Hush: the Hushlings and their saucers
  S('nebula', 'spore', 'Hush Spore', 'alien', '#', 300, 'One cell, one bad idea.'),
  S('nebula', 'minisaucer', 'Scout Saucer', 'saucer', '##', 290, 'Hums a tune you can\'t place.'),
  S('nebula', 'beamsaucer', 'Beam Saucer', 'saucer', '###/.#.', 280, 'Lifts cows. And ships.'),
  S('nebula', 'voidmanta', 'Nebula Manta', 'alien', '#.#/###', 260, 'Glides on dark gas.'),
  S('nebula', 'hivelantern', 'Hush Lantern', 'saucer', '##/##/##', 310, 'A stack of glowing saucers.'),
  S('nebula', 'bigsaucer', 'Grand Saucer', 'saucer', '.##./####', 270, 'The size of a moon, nearly.'),
  // Driftcoil Stream: the Comet Riders (star travellers)
  S('driftcoil', 'pod', 'Escape Pod', 'rocket', '#', 50, 'Always ready to leave.'),
  S('driftcoil', 'starhopper', 'Star Hopper', 'rocket', '##', 20, 'Two seats, full throttle.'),
  S('driftcoil', 'solarsail', 'Solar Sail', 'rocket', '#./##', 55, 'Catches starlight like wind.'),
  S('driftcoil', 'comettrail', 'Comet Tail', 'rocket', '##../.##./..##', 40, 'Leaves a trail of sparks.'),
  S('driftcoil', 'starcruiser', 'Star Cruiser', 'rocket', '.#./###/###', 210, 'Long trips, warm beds, big guns.'),
  S('driftcoil', 'warpliner', 'Warp Liner', 'rocket', '######', 195, 'Six cells long, faster than light.'),
  // Wellspring Singularity: the Void Choir
  S('wellspring', 'voidmote', 'Void Mote', 'void', '#', 270, 'A speck of nothing, staring.'),
  S('wellspring', 'gloopslug', 'Gloop Slug', 'void', '###', 280, 'Leaves a trail across the stars.'),
  S('wellspring', 'gravsquid', 'Gravity Squid', 'void', '.#./###/###', 265, 'Bends light around its arms.'),
  S('wellspring', 'novahydra', 'Nova Hydra', 'void', '#.#.#/#####', 340, 'Three heads, one appetite.'),
  S('wellspring', 'wellengine', 'Well Engine', 'void', '##/##', 250, 'A black hole on a leash.'),
  S('wellspring', 'tentacle', 'Choir Tendril', 'void', '#../###', 290, 'Sings as it reaches for you.'),
  // Halo Ring: the Ring Builders (crystal folk)
  S('halo', 'crystalseed', 'Crystal Seed', 'crystal', '#', 175, 'It will grow up to be a ship.'),
  S('halo', 'shardship', 'Shard Skiff', 'crystal', '##/#.', 185, 'Cut from one clean crystal.'),
  S('halo', 'prismlance', 'Prism Lance', 'crystal', '####', 170, 'Light goes in, a beam comes out.'),
  S('halo', 'halostation', 'Halo Station', 'fort', '###/#.#/###', 190, 'A ring with a hole for docking.'),
  S('halo', 'geodeark', 'Geode Ark', 'crystal', '###/###', 160, 'Plain outside, dazzling inside.'),
  S('halo', 'crystalwyrm', 'Crystal Leviathan', 'crystal', '..#../.###./#####', 180, 'Grown, not built.'),
  // Hivecrown Void: the Star Legion (humans) against the Hive
  S('hivecrown', 'legionfighter', 'Legion Fighter', 'rocket', '##', 215, 'Small, brave, and loud.'),
  S('hivecrown', 'legionfrigate', 'Legion Frigate', 'rocket', '####/.#..', 220, 'The Legion\'s work horse.'),
  S('hivecrown', 'legioncarrier', 'Legion Carrier', 'rocket', '#####/.###.', 225, 'A hangar with engines.'),
  S('hivecrown', 'eclipse', 'Eclipse Battleplate', 'rocket', '###/###/###', 235, 'Blots out the sun when it parks.'),
  S('hivecrown', 'broodling', 'Broodling', 'hive', '##', 40, 'Hatched this morning, hungry already.'),
  S('hivecrown', 'cosmicjelly', 'Hive Jelly', 'hive', '###/#.#/#.#', 35, 'Drifting legs that sting.'),
  S('hivecrown', 'hivepod', 'Hive Pod', 'hive', '.##/###/##.', 45, 'A honeycomb that flies.'),
  S('hivecrown', 'mothership', 'Brood Mothership', 'hive', '#.#.#/#####/.###.', 30, 'Where the broodlings come from.'),

  // ----- boss flagships (armor: indexes of cells that take two hits) -----
  B('brinewake', 'b_harbormaw', 'Harbour Maw', 'beast', '.###./#####/.#.#.', 200, 'The thing that eats the fishing nets.', [2, 6]),
  B('kelpmarrow', 'b_reefmother', 'Reef Mother', 'shell', '.##./####/####/.##.', 330, 'A coral heart the size of a town.', [3, 4, 7, 8]),
  B('gullspire', 'b_blackgull', 'The Black Gull', 'hull', '#....#/######/.####.', 0, 'The corsair king\'s ship, all sails black.', [7, 8, 9, 10]),
  B('frostmere', 'b_glacierback', 'Glacierback', 'ice', '..#../.###./#####/.#.#.', 205, 'An iceberg that is really a whale.', [2, 4, 7, 8]),
  B('tidewrack', 'b_brasskraken', 'Brass Kraken', 'sub', '.##./####/#..#/#..#', 38, 'Eight arms of riveted brass.', [1, 2, 4, 5, 6, 7]),
  B('cindervault', 'b_forgetitan', 'Forge Titan', 'golem', '#.#/###/###/#.#', 10, 'A walking volcano with fists.', [3, 4, 5, 6, 7]),
  B('glasswater', 'b_mirrorqueen', 'Mirror Queen', 'glass', '.#.#./#####/.###.', 300, 'Shows you only what you want to see.', [5, 6, 7, 8, 9]),
  B('lighthouse', 'b_grandadmiral', 'Grand Bastion', 'fort', '#####/#.#.#/#####', 225, 'The Admiralty\'s floating capital.', [0, 4, 8, 12]),
  B('orbit', 'b_overclock', 'Overclock Prime', 'robot', '.###./#####/#.#.#/#...#', 195, 'The Lattice\'s master computer.', [1, 2, 3, 6, 7]),
  B('shardbelt', 'b_gnawking', 'Gnaw King', 'alien', '##.##/#####/.###.', 85, 'Ate a moon. Still hungry.', [5, 6, 7, 8, 9]),
  B('nebula', 'b_hushmother', 'Hush Mothership', 'saucer', '..##../.####./######', 280, 'The saucer all saucers come home to.', [2, 3, 4, 5]),
  B('driftcoil', 'b_cometlord', 'Comet Throne', 'rocket', '#....../#######/.#####.', 30, 'Rides the solar wind like a horse.', [2, 3, 4, 5, 6]),
  B('wellspring', 'b_singularity', 'The Hungry Choir', 'void', '.#.#./#####/#####/.#.#.', 265, 'A song that swallows light.', [3, 5, 6, 7, 8, 9, 10]),
  B('halo', 'b_haloheart', 'Halo Heart', 'crystal', '.###./##.##/.###.', 175, 'The crystal core that holds the ring up.', [0, 1, 2, 7, 8, 9]),
  B('hivecrown', 'b_hivecrown', 'The Hivecrown', 'hive', '#.#.#/#####/#####/.###.', 40, 'The queen\'s living palace.', [4, 5, 6, 7, 8, 9, 10, 11, 12]),
];

export const SHIP_BY_ID = Object.fromEntries(SHIPS.map((s) => [s.id, s]));
export const shipById = (id) => SHIP_BY_ID[id] || null;
/** The ships a player may pick in the fleet editor (no boss flagships). */
export const FLEET_SHIPS = SHIPS.filter((s) => !s.boss);
