// The bosses: one at the end of every world, from that world's own faction.
// A boss sails a flagship (armoured cells take two hits) with escorts, and has tricks:
//   regen N   every N of its turns, one hit cell on a boss ship heals
//   spawn     every spawnEvery of its turns a small creature hatches somewhere new (at most 4)
//   move      in phase 2 it moves one undamaged escort somewhere else (once)
//   power     a big boss power, announced `warn` turns ahead (you see where it will land)
// Phase 2 starts when the flagship has taken half its hits: the boss then fires one more shot a turn.
// look: same as the captains' (sprites.js draws it bigger, with a crown of spikes).

const D = (o) => ({ regen: 0, spawn: null, spawnEvery: 0, move: false, warn: 1, every: 5, ...o, look: { eye: '#231c1a', coat2: '#d9c9a3', beard: 'none', hat: 'none', prop: 'none', style: 'short', ...o.look } });

export const BOSSES = [
  D({ id: 'maw', world: 'brinewake', name: 'Old Netmaw', title: 'Terror of the Harbour', flagship: 'b_harbormaw', escorts: ['terncutter', 'reedskiff', 'bobber'],
    power: 'b_crossfire', every: 6, taunt: 'Your little boats look delicious.',
    look: { species: 'fish', skin: '#5a7a8a', hair: '#3a5a6a', style: 'none', coat: '#2a4a5a', coat2: '#c8d8a0', eye: '#ffd23f', beard: 'whiskers' } }),
  D({ id: 'reefmother', world: 'kelpmarrow', name: 'The Reef Mother', title: 'Heart of the Coral', flagship: 'b_reefmother', escorts: ['eelpair', 'urchin', 'clamlet'],
    power: 'b_quake', regen: 4, taunt: 'Every wound you give me, the reef will mend.',
    look: { species: 'fish', skin: '#d87a8a', hair: '#f0b0c0', style: 'long', hat: 'crown', coat: '#8a3a5a', coat2: '#f0d8a0', eye: '#2a1a2a' } }),
  D({ id: 'corsairking', world: 'gullspire', name: 'Captain Blackgull', title: 'Corsair King', flagship: 'b_blackgull', escorts: ['jollysloop', 'cannonraft', 'powderkeg'],
    power: 'b_broadside', move: true, taunt: 'Surrender your gold and I\'ll only sink half of you.',
    look: { skin: '#c8906a', hair: '#1a1a1a', style: 'curly', beard: 'full', hat: 'tricorn', coat: '#1e1e2a', coat2: '#c8a040', prop: 'sword', belt: '#5a2a1a' } }),
  D({ id: 'glacierback', world: 'frostmere', name: 'Glacierback', title: 'The Sleeping Berg', flagship: 'b_glacierback', escorts: ['sealpup', 'snowball', 'iglookeep'],
    power: 'b_starburst', regen: 5, taunt: 'Mmmh. Who knocks on my ice?',
    look: { species: 'yeti', skin: '#a8c8e0', hair: '#f0f8ff', style: 'shaggy', beard: 'full', coat: '#4a6a8a', coat2: '#e0f0ff', eye: '#3a6aaa' } }),
  D({ id: 'brasskraken', world: 'tidewrack', name: 'Admiral Kettleclaw', title: 'Pilot of the Brass Kraken', flagship: 'b_brasskraken', escorts: ['minisub', 'torpedoboat', 'buoymine'],
    power: 'b_broadside', spawn: 'buoymine', spawnEvery: 4, taunt: 'Eight arms, eight torpedoes. Do the maths.',
    look: { skin: '#c89a7a', hair: '#8a8a8a', style: 'short', beard: 'mustache', hat: 'helmet', coat: '#8a6a2a', coat2: '#e8c870', prop: 'wrench' } }),
  D({ id: 'forgetitan', world: 'cindervault', name: 'The Forge Titan', title: 'Mountain That Walks', flagship: 'b_forgetitan', escorts: ['slagboat', 'ember', 'firebarge'],
    power: 'b_starburst', spawn: 'ember', spawnEvery: 4, taunt: 'I was burning before your sea was water.',
    look: { species: 'golem', skin: '#4a3a38', hair: '#ff6a2a', style: 'flame', coat: '#2a1e1c', coat2: '#ff8a3d', eye: '#fff07a' } }),
  D({ id: 'mirrorqueen', world: 'glasswater', name: 'The Mirror Queen', title: 'Lady of Reflections', flagship: 'b_mirrorqueen', escorts: ['prism', 'gondola', 'mirageserpent'],
    power: 'b_quake', move: true, taunt: 'Which one of me will you shoot?',
    look: { species: 'glass', skin: '#e8d8ff', hair: '#ffffff', style: 'long', hat: 'crown', coat: '#8a6ac8', coat2: '#f0e0ff', eye: '#6a3ac8', prop: 'orb' } }),
  D({ id: 'grandbastion', world: 'lighthouse', name: 'Lord High Admiral Strand', title: 'Master of the Bastion', flagship: 'b_grandadmiral', escorts: ['ironkettle', 'pilotboat', 'mistral'],
    power: 'b_broadside', every: 4, move: true, taunt: 'The Admiralty does not lose. It reschedules.',
    look: { skin: '#e0b090', hair: '#e8e8e8', style: 'short', beard: 'full', hat: 'bicorne', coat: '#1a2440', coat2: '#e8c050', prop: 'spyglass' } }),
  D({ id: 'overclock', world: 'orbit', name: 'Overclock Prime', title: 'The Lattice\'s Master', flagship: 'b_overclock', escorts: ['blinkdrone', 'bolt', 'gearwalker'],
    power: 'b_crossfire', every: 4, spawn: 'bolt', spawnEvery: 5, regen: 6, taunt: 'Calculating your defeat... done.',
    look: { species: 'robot', skin: '#c8c8d8', hair: '#ff4a4a', style: 'none', hat: 'dish', coat: '#3a3a4a', coat2: '#ff4a4a', eye: '#ff4a4a' } }),
  D({ id: 'gnawking', world: 'shardbelt', name: 'The Gnaw King', title: 'Eater of Moons', flagship: 'b_gnawking', escorts: ['gnawmite', 'rockgnawer', 'cometshard'],
    power: 'b_starburst', spawn: 'gnawmite', spawnEvery: 3, taunt: 'Your ships are crunchy. I can tell.',
    look: { species: 'alien', skin: '#7a9a3a', hair: '#4a6a1a', style: 'none', hat: 'antenna', coat: '#3a2a4a', coat2: '#c8e07a', eye: '#ff2a2a' } }),
  D({ id: 'hushmother', world: 'nebula', name: 'The Hush Mother', title: 'Queen of the Saucers', flagship: 'b_hushmother', escorts: ['minisaucer', 'beamsaucer', 'spore'],
    power: 'b_quake', regen: 4, move: true, taunt: 'Shhh. You will not hear me coming.',
    look: { species: 'alien', skin: '#a890c8', hair: '#6a4a8a', style: 'none', hat: 'dome', coat: '#3a2a5a', coat2: '#f0d8ff', eye: '#1a1a1a' } }),
  D({ id: 'cometthrone', world: 'driftcoil', name: 'Halcyon Vex', title: 'Rider of the Comet Throne', flagship: 'b_cometlord', escorts: ['starhopper', 'solarsail', 'pod'],
    power: 'b_broadside', every: 4, spawn: 'pod', spawnEvery: 4, taunt: 'You\'re slow. I\'m already behind you.',
    look: { skin: '#e0b088', hair: '#ff8a3d', style: 'long', beard: 'goatee', hat: 'none', coat: '#2a1a4a', coat2: '#5ef2d6', scarf: '#5ef2d6', prop: 'staff', eye: '#5ef2d6' } }),
  D({ id: 'choir', world: 'wellspring', name: 'The Hungry Choir', title: 'Song at the Bottom of the Well', flagship: 'b_singularity', escorts: ['voidmote', 'gloopslug', 'tentacle'],
    power: 'b_quake', every: 4, regen: 4, spawn: 'voidmote', spawnEvery: 4, taunt: 'Sing with us. Everyone does, in the end.',
    look: { species: 'void', skin: '#2a2038', hair: '#0e0a16', style: 'hood', coat: '#1a1424', coat2: '#ff4a6a', eye: '#ff4a6a' } }),
  D({ id: 'haloheart', world: 'halo', name: 'The Halo Heart', title: 'Core of the Ring', flagship: 'b_haloheart', escorts: ['crystalseed', 'shardship', 'prismlance'],
    power: 'b_starburst', every: 4, regen: 4, move: true, taunt: 'I hold up a world. You can\'t even hold a course.',
    look: { species: 'crystal', skin: '#88e0f0', hair: '#ffffff', style: 'none', hat: 'crown', coat: '#2a3a6a', coat2: '#88e0f0', eye: '#ffffff' } }),
  D({ id: 'vyrrha', world: 'hivecrown', name: 'Queen Vyrrha', title: 'The Hivecrown', flagship: 'b_hivecrown', escorts: ['broodling', 'hivepod', 'cosmicjelly'],
    power: 'b_crossfire', every: 3, regen: 3, spawn: 'broodling', spawnEvery: 3, move: true, taunt: 'Every star will hum with my children.',
    look: { species: 'insect', skin: '#c8a040', hair: '#6a3a1a', style: 'none', hat: 'crown', coat: '#5a1a2a', coat2: '#f0d060', eye: '#ff2a6a' } }),
];

export const BOSS_BY_WORLD = Object.fromEntries(BOSSES.map((b) => [b.world, b]));
export const bossById = (id) => BOSSES.find((b) => b.id === id) || null;
