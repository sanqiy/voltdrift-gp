'use strict';
/* VOLTDRIFT GP — content tables.
   4 cups x 3 tracks = 12 circuits, 8 racers, 6 items, 12 paint jobs.
   Every count in the title is reachable in play from these tables. */

const VD = window.VD = window.VD || {};

/* Seeded RNG so tracks, scenery and screenshot staging are reproducible. */
VD.rng = function rng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
};

/* Twelve paint jobs for the player's kart (body, trim, helmet). */
VD.PAINTS = [
  { name: 'Volt Yellow', body: '#ffd23e', trim: '#141a2e', helmet: '#ff5d47' },
  { name: 'Arc Cyan',    body: '#35c4dc', trim: '#0e2a3a', helmet: '#f4f1e6' },
  { name: 'Ember Red',   body: '#e63b2e', trim: '#2b0f0c', helmet: '#ffd23e' },
  { name: 'Violet Coil', body: '#7b4fd0', trim: '#1d1038', helmet: '#7ee8fa' },
  { name: 'Meadow',      body: '#4fae4a', trim: '#12300f', helmet: '#f4f1e6' },
  { name: 'Tangerine',   body: '#f5821f', trim: '#381a04', helmet: '#141a2e' },
  { name: 'Bubblegum',   body: '#ef7fb8', trim: '#3d1228', helmet: '#ffffff' },
  { name: 'Glacier',     body: '#dfe9f2', trim: '#33506b', helmet: '#35c4dc' },
  { name: 'Midnight',    body: '#232a45', trim: '#ffd23e', helmet: '#ffd23e' },
  { name: 'Copper',      body: '#c47b4a', trim: '#33190a', helmet: '#f4f1e6' },
  { name: 'Mint Static', body: '#5fd6a4', trim: '#0c3324', helmet: '#ff5d47' },
  { name: 'Checker',     body: '#f4f1e6', trim: '#141a2e', helmet: '#141a2e' },
];

/* Seven named rivals. skill = top-speed factor, nerve = how late they brake,
   spite = how eagerly they fire items at whoever is ahead. */
VD.RIVALS = [
  { name: 'NOVA',  paint: 3,  skill: 1.015, nerve: 0.92, spite: 0.8 },
  { name: 'PIP',   paint: 1,  skill: 0.995, nerve: 0.85, spite: 0.5 },
  { name: 'BRAM',  paint: 4,  skill: 0.985, nerve: 0.78, spite: 0.4 },
  { name: 'ZED',   paint: 8,  skill: 1.005, nerve: 0.95, spite: 0.9 },
  { name: 'MIRA',  paint: 6,  skill: 0.99,  nerve: 0.88, spite: 0.6 },
  { name: 'OTTO',  paint: 9,  skill: 0.975, nerve: 0.72, spite: 0.3 },
  { name: 'LUX',   paint: 2,  skill: 1.0,   nerve: 0.9,  spite: 0.7 },
];

/* Six items. weight shifts with race position: leaders draw defence,
   tail-enders draw the big guns, so no race is decided on lap one. */
VD.ITEMS = {
  cell:      { label: 'CELL',      glyph: '⚡', color: '#ffd23e',
               blurb: 'Instant discharge boost' },
  slick:     { label: 'OIL SLICK', glyph: '●',  color: '#3a4157',
               blurb: 'Drop a spinning hazard behind you' },
  spark:     { label: 'SEEKER',    glyph: '✦',  color: '#7ee8fa',
               blurb: 'Homing spark hunts the kart ahead' },
  insulator: { label: 'INSULATOR', glyph: '◎',  color: '#5fd6a4',
               blurb: 'Shield bubble for 8 seconds' },
  overvolt:  { label: 'OVERVOLT',  glyph: '★',  color: '#ff5d47',
               blurb: '6 seconds fast and untouchable' },
  mine:      { label: 'CAP MINE',  glyph: '✸',  color: '#f5821f',
               blurb: 'Capacitor mine: big blast radius' },
};
VD.ITEM_KEYS = Object.keys(VD.ITEMS);

/* Four cups. Each theme drives ground, kerbs, scenery and light. */
VD.CUPS = [
  { id: 'meadow', name: 'MEADOW CUP', tag: 'Rolling green, honest corners',
    ground: '#3e7a35', groundAlt: '#478a3c', road: '#4a4f5e', kerbA: '#e63b2e',
    kerbB: '#f4f1e6', scenery: 'trees', sky: '#bfe3ff' },
  { id: 'harbor', name: 'HARBOR CUP', tag: 'Salt air and dockside hairpins',
    ground: '#2e6f8e', groundAlt: '#357d9f', road: '#565b68', kerbA: '#ffd23e',
    kerbB: '#141a2e', scenery: 'crates', sky: '#ffe3b3' },
  { id: 'ember', name: 'EMBER CUP', tag: 'Ash fields under a low sun',
    ground: '#5b3a2e', groundAlt: '#664233', road: '#3c3f4a', kerbA: '#ff5d47',
    kerbB: '#2b0f0c', scenery: 'rocks', sky: '#ffb37e' },
  { id: 'aurora', name: 'AURORA CUP', tag: 'Night ice, lights on the snow',
    ground: '#c9d8e8', groundAlt: '#d7e5f2', road: '#3d4a63', kerbA: '#35c4dc',
    kerbB: '#f4f1e6', scenery: 'pines', sky: '#16264d' },
];

/* Twelve circuits. shape = radius multipliers around the loop (14 control
   points, Catmull-Rom smoothed); width = half road width in world units.
   Names say what the corners will do to you. */
VD.TRACKS = [
  { cup: 0, name: 'Cloverleaf Meadows', seed: 1101, width: 92,
    shape: [1,.82,1.05,.78,1.1,.86,1,.8,1.08,.84,1.02,.9,1.06,.88] },
  { cup: 0, name: 'Haybale Hairpin', seed: 1102, width: 88,
    shape: [1.12,.7,.72,1.05,.95,.68,1.1,.9,.74,1.08,.96,.7,.98,1.04] },
  { cup: 0, name: 'Orchard Spiral', seed: 1103, width: 90,
    shape: [.9,1,.86,1.12,.8,.94,1.08,.84,.98,1.14,.82,.92,1.04,.88] },
  { cup: 1, name: 'Dockyard Dash', seed: 2201, width: 90,
    shape: [1.08,.86,.9,1.12,.78,.96,1.04,.82,1.1,.88,.94,.76,1.02,.92] },
  { cup: 1, name: 'Lighthouse Loop', seed: 2202, width: 94,
    shape: [1,.94,1.06,.88,1.1,.92,1,.9,1.08,.86,1.02,.96,1.04,.9] },
  { cup: 1, name: 'Tidepool Chicane', seed: 2203, width: 86,
    shape: [.94,.72,1.1,.7,.98,1.12,.74,.92,1.06,.72,1,.9,.78,1.08] },
  { cup: 2, name: 'Ashfall Ridge', seed: 3301, width: 90,
    shape: [1.1,.8,.96,.74,1.12,.88,.8,1.06,.92,.72,1.08,.9,.84,1] },
  { cup: 2, name: 'Cinder Switchbacks', seed: 3302, width: 85,
    shape: [.88,.7,1.06,.68,.94,1.1,.72,.86,1.04,.7,.96,1.08,.76,.92] },
  { cup: 2, name: 'Caldera Rim', seed: 3303, width: 96,
    shape: [1.04,.98,1.1,.92,1.06,.96,1.12,.94,1.02,1.08,.9,1,1.06,.95] },
  { cup: 3, name: 'Aurora Iceway', seed: 4401, width: 94,
    shape: [1.06,.9,1,.84,1.12,.88,.96,1.08,.82,1.02,.92,.86,1.1,.94] },
  { cup: 3, name: 'Frozen Fjord', seed: 4402, width: 88,
    shape: [.96,.74,1.12,.8,.9,1.08,.72,1,.86,1.14,.78,.94,1.04,.84] },
  { cup: 3, name: 'Midnight Circuit', seed: 4403, width: 90,
    shape: [1.12,.84,.92,1.06,.76,1,.88,1.14,.8,.98,1.08,.82,.94,1.02] },
];

/* Championship points for places 1..8. */
VD.POINTS = [15, 12, 10, 8, 6, 4, 2, 1];

VD.CONFIG = {
  laps: 3,
  racers: 8,
  samples: 720,          // spline samples per lap
  kartRadius: 17,
  topSpeed: 430,         // world units / second
  accel: 340,
  brake: 560,
  reverseTop: 150,
  steerRate: 2.55,       // rad / second at full lock
  gripRoad: 9.5,         // lateral velocity damping on tarmac
  gripDrift: 2.1,        // ... while drifting: the slide is the point
  gripOffroad: 5.0,
  offroadTop: 215,
  voltChargeRate: 58,    // volt per second of clean drift
  voltTiers: [           // discharge tiers by meter at release
    { at: 100, name: 'OVERDRIVE', boost: 1.65, time: 1.5, color: '#c792ff' },
    { at: 70,  name: 'ARC BOOST', boost: 1.45, time: 1.1, color: '#ff9d3e' },
    { at: 35,  name: 'SPARK',     boost: 1.28, time: 0.8, color: '#7ee8fa' },
  ],
  itemRows: 5,           // item-box rows per lap
  boxesPerRow: 4,
  boxRespawn: 6,
};
