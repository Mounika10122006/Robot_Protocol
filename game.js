'use strict';

const CELL = 60, COLS = 8, ROWS = 7;

const COMMANDS = {
  UP:    { dx: 0,  dy: -1, icon: '\u25B2' },
  DOWN:  { dx: 0,  dy: 1,  icon: '\u25BC' },
  LEFT:  { dx: -1, dy: 0,  icon: '\u25C0' },
  RIGHT: { dx: 1,  dy: 0,  icon: '\u25B6' }
};

const CARDS = {
  UP: COMMANDS.UP, DOWN: COMMANDS.DOWN, LEFT: COMMANDS.LEFT, RIGHT: COMMANDS.RIGHT,
  REP2: { icon: '\u21BB2', repeat: 2 },
  REP3: { icon: '\u21BB3', repeat: 3 }
};

const LEVELS = [
  {
    title: 'LEVEL 1 - STARTER PROTOCOL',
    intro: 'Arrange UP, DOWN, LEFT and RIGHT cards to guide the robot to the green destination. Walls block your path.',
    map: [
      '########',
      '#S...#D#',
      '#.##.#.#',
      '#.#..#.#',
      '#......#',
      '#.#.##.#',
      '########'
    ],
    cap: 14, time: 90, base: 500, loops: false
  },
  {
    title: 'LEVEL 2 - ADVANCED PROTOCOL',
    intro: 'The destination is locked. Step on BOTH switches to unlock it. Red firewalls destroy the robot and your resources are strictly capped.',
    map: [
      '########',
      '#K.X..K#',
      '#......#',
      '#.##.#.#',
      '#.X..X.#',
      '#S....D#',
      '########'
    ],
    cap: 16, time: 100, base: 1000, loops: false
  },
  {
    title: 'LEVEL 3 - DEEP NETWORK',
    intro: 'New: REPEAT cards! They redo the move before them, so long corridors cost fewer resources.',
    map: [
      '########',
      '#S.X..K#',
      '#.#...##',
      '#.#..X.#',
      '#.##.#.#',
      '#K....D#',
      '########'
    ],
    cap: 19, time: 130, base: 1500, loops: true
  },
  {
    title: 'LEVEL 4 - PORTAL GRID',
    intro: 'New: purple TELEPORTERS. Stepping on one sends the robot to its twin. A wall splits the network in two.',
    map: [
      '########',
      '#S..#.D#',
      '#.X.#X.#',
      '#.A.#..#',
      '#...#B.#',
      '#K..#.K#',
      '########'
    ],
    cap: 13, time: 120, base: 2000, loops: true
  },
  {
    title: 'LEVEL 5 - LASER GAUNTLET',
    intro: 'New: LASER GATES flip on/off every 2 steps (the small number counts down). Even a bump counts as a step. Time your moves!',
    map: [
      '########',
      '#S.L..K#',
      '#.#..#.#',
      '#.#..#l#',
      '#.#..#.#',
      '#K...XD#',
      '########'
    ],
    cap: 16, time: 150, base: 2500, loops: true
  }
];

