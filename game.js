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


function buildRuntime(def) {
  const rt = { tiles: [], start: { x: 1, y: 1 }, pads: {}, swIndex: {}, totalSwitches: 0, fullMask: 0 };
  def.map.forEach((row, y) => {
    rt.tiles[y] = [];
    for (let x = 0; x < COLS; x++) {
      let ch = row[x];
      if (ch === 'S') { rt.start = { x, y }; ch = '.'; }
      if (ch === 'K') rt.swIndex[x + ',' + y] = rt.totalSwitches++;
      if (ch === 'A' || ch === 'B') rt.pads[ch] = { x, y };
      rt.tiles[y][x] = ch;
    }
  });
  rt.fullMask = (1 << rt.totalSwitches) - 1;
  return rt;
}

function tileOf(tiles, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return '#';   
  return tiles[y][x];
}

function laserActive(ch, tick) {
  const phase = Math.floor(tick / 2) % 2;
  return ch === 'L' ? phase === 0 : phase === 1;
}


function stepRules(rt, st, dir) {
  const ns = { x: st.x, y: st.y, sw: st.sw, tick: st.tick + 1 };
  const out = { nx: st.x, ny: st.y, blocked: false, locked: false, nothing: false,
                died: null, switchIdx: -1, teleport: null, won: false, st: ns };
  if (!dir) { out.blocked = true; out.nothing = true; return out; }   // repeat with nothing to repeat

  const c = COMMANDS[dir];
  const nx = st.x + c.dx, ny = st.y + c.dy;
  const t = tileOf(rt.tiles, nx, ny);
  out.nx = nx; out.ny = ny;
  out.locked = (t === 'D' && st.sw !== rt.fullMask);
  if (t === '#' || out.locked) { out.blocked = true; out.nx = st.x; out.ny = st.y; return out; }   // collision

  ns.x = nx; ns.y = ny;
  if (t === 'X') out.died = 'firewall';
  else if ((t === 'L' || t === 'l') && laserActive(t, st.tick)) out.died = 'laser';
  else if (t === 'K') {
    const i = rt.swIndex[nx + ',' + ny];
    if (!(ns.sw & (1 << i))) { ns.sw |= (1 << i); out.switchIdx = i; }
  } else if (t === 'A' || t === 'B') {
    const p = rt.pads[t === 'A' ? 'B' : 'A'];
    ns.x = p.x; ns.y = p.y; out.teleport = p;
  } else if (t === 'D') out.won = true;
  return out;
}

function buildSteps(queue) {
  const steps = [];
  let last = null;
  queue.forEach((c, i) => {
    const rep = CARDS[c].repeat;
    if (rep) {
      if (last) for (let k = 1; k < rep; k++) steps.push({ dir: last, card: i });
      else steps.push({ dir: null, card: i });
    } else {
      steps.push({ dir: c, card: i });
      last = c;
    }
  });
  return steps;
}

function applyCard(rt, st, last, card) {
  const rep = CARDS[card].repeat;
  let dirs, newLast = last;
  if (rep) { if (!last) return null; dirs = new Array(rep - 1).fill(last); }
  else { dirs = [card]; newLast = card; }
  let cur = st;
  for (const d of dirs) {
    const o = stepRules(rt, cur, d);
    if (o.died) return null;
    cur = o.st;
    if (o.won) return { st: cur, last: newLast, won: true };
  }
  return { st: cur, last: newLast, won: false };
}

function solvePar(rt, loops) {
  const cards = Object.keys(COMMANDS).concat(loops ? ['REP2', 'REP3'] : []);
  const key = (s, last) => s.x + ',' + s.y + ',' + s.sw + ',' + (s.tick % 4) + ',' + (last || '-');
  const s0 = { x: rt.start.x, y: rt.start.y, sw: 0, tick: 0 };
  let frontier = [{ s: s0, last: null }];
  const seen = new Set([key(s0, null)]);
  for (let depth = 1; depth <= 40; depth++) {
    const next = [];
    for (const n of frontier) {
      for (const c of cards) {
        const r = applyCard(rt, n.s, n.last, c);
        if (!r) continue;
        if (r.won) return depth;
        const s = { x: r.st.x, y: r.st.y, sw: r.st.sw, tick: r.st.tick % 4 };
        const k = key(s, r.last);
        if (seen.has(k)) continue;
        seen.add(k);
        next.push({ s, last: r.last });
      }
    }
    frontier = next;
  }
  return 99;
}


