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



LEVELS.forEach(l => { l.par = solvePar(buildRuntime(l), l.loops); });

const START_INTEGRITY = 3;     
const TIME_STAR_FRACTION = 0.4; 
let stepMs = 360;              
const VW = 480, VH = 420, SCALE = 2;   

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

let levelIndex = 0, RT = buildRuntime(LEVELS[0]);
let sim = { x: 1, y: 1, sw: 0, tick: 0 };       
let queue = [], steps = [];
let robot = { x: 1, y: 1, drawX: 1, drawY: 1, face: 'DOWN' };
let running = false, stepIdx = 0, anim = null;
let state = 'menu';                              
let helpPaused = false;
let score = 0, levelStartScore = 0, best = 0, totalStars = 0, levelStartStars = 0;
let timeLeft = 0, integrity = START_INTEGRITY;
let flash = 0, shake = 0, bannerT = 0, clock = 0;
let particles = [], rings = [], floaters = [], trail = [];
let dragIdx = -1;
let timerOn = false;     
let preview = null;      


const rain = [];
for (let i = 0; i < 24; i++) rain.push({ y: Math.random() * 420, speed: 25 + Math.random() * 55 });

const $ = id => document.getElementById(id);
const cap = () => LEVELS[levelIndex].cap;
const allSwitchesOn = () => sim.sw === RT.fullMask;
const lerp = (a, b, t) => a + (b - a) * t;

function setStatus(text, kind) {
  const s = $('status');
  s.textContent = text;
  s.className = kind || '';
}

try { best = parseInt(localStorage.getItem('robotProtocolBest'), 10) || 0; } catch (e) { best = 0; }
function saveBest() {
  if (score > best) {
    best = score;
    try { localStorage.setItem('robotProtocolBest', String(best)); } catch (e) {}
    return true;
  }
  return false;
}

let audioCtx = null, muted = false;
function ac() {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function tone(freq, dur, type, vol, slide, delay) {
  if (muted) return;
  const a = ac(); if (!a) return;
  const t0 = a.currentTime + (delay || 0);
  const o = a.createOscillator(), g = a.createGain();
  o.type = type || 'square';
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(vol || 0.05, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(a.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

function noise(dur, vol, f0, f1, delay) {
  if (muted) return;
  const a = ac(); if (!a) return;
  const t0 = a.currentTime + (delay || 0);
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'lowpass';
  f.frequency.setValueAtTime(f0, t0);
  f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(a.destination);
  src.start(t0);
}
const SFX = {
  click:  () => tone(700, 0.04, 'square', 0.03),
  add:    () => tone(520, 0.08, 'square', 0.045, 280),
  remove: () => tone(440, 0.09, 'square', 0.045, -230),
  step:   () => tone(210, 0.08, 'triangle', 0.08, 70),
  bump:   () => { tone(130, 0.16, 'sawtooth', 0.08, -70); noise(0.12, 0.06, 900, 200); },
  boom:   () => { noise(0.6, 0.2, 2600, 90); tone(170, 0.5, 'sawtooth', 0.1, -130); },
  laser:  () => { tone(1300, 0.28, 'sawtooth', 0.06, -1000); noise(0.2, 0.05, 3000, 600); },
  tele:   () => { tone(300, 0.28, 'sine', 0.08, 900); tone(1000, 0.25, 'sine', 0.05, -600, 0.12); },
  sw:     () => { tone(520, 0.1, 'sine', 0.08); tone(780, 0.18, 'sine', 0.08, 0, 0.09); },
  star:   i => tone(660 + i * 220, 0.25, 'triangle', 0.08, 0, i * 0.22),
  win:    () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'square', 0.06, 0, i * 0.12)),
  lose:   () => [400, 300, 200].forEach((f, i) => tone(f, 0.3, 'sawtooth', 0.07, 0, i * 0.18))
};

function resetRobot() {
  sim = { x: RT.start.x, y: RT.start.y, sw: 0, tick: 0 };
  robot = { x: RT.start.x, y: RT.start.y, drawX: RT.start.x, drawY: RT.start.y, face: 'DOWN' };
  running = false; anim = null; stepIdx = 0; steps = []; trail = [];
}

function loadLevel(i, keepCards) {
  const kept = keepCards ? queue.slice(0, LEVELS[i].cap) : [];   
  levelIndex = i;
  const def = LEVELS[i];
  RT = buildRuntime(def);
  resetRobot();
  queue = kept;
  timerOn = false;                 
  timeLeft = def.time;
  integrity = START_INTEGRITY;
  levelStartScore = score;
  levelStartStars = totalStars;
  state = 'playing';
  bannerT = 2.4;
  
  document.querySelectorAll('.cmd.loop').forEach(b => { b.hidden = !def.loops; });
  $('paletteNote').hidden = !def.loops;
  hideOverlay();
  setStatus(def.intro + ' The timer starts with your first card.');
  renderQueue();
  updateHUD();
}

function startGame() { score = 0; totalStars = 0; loadLevel(0); }
function restartLevel() {
  if (state === 'menu') return;
  score = levelStartScore; totalStars = levelStartStars;
  loadLevel(levelIndex, true);     
  setStatus('Level restarted. Your cards were kept - tweak them and press Execute. The timer restarts when you add a card or Execute.');
}

function togglePause() {
  if (helpPaused) return;
  if (state === 'playing') {
    state = 'paused';
    showOverlay('PAUSED', 'Timer stopped.', '', [{ label: 'Resume', fn: togglePause }]);
  } else if (state === 'paused') {
    state = 'playing';
    hideOverlay();
  }
  renderQueue();
}

function updateHUD() {
  $('hudLevel').textContent = (levelIndex + 1) + '/' + LEVELS.length;
  $('hudScore').textContent = score;
  $('hudBest').textContent = best;
  const t = $('hudTime');
  t.textContent = Math.max(0, Math.ceil(timeLeft));
  t.classList.toggle('danger', timerOn && timeLeft <= 15 && state === 'playing');
  t.classList.toggle('idle', !timerOn && state === 'playing');     // grey = waiting for your first card
  const left = cap() - queue.length;
  $('hudRes').textContent = left;
  $('hudRes').classList.toggle('danger', left === 0);
  $('hudLives').textContent = '\u2764'.repeat(Math.max(0, integrity)) || '0';
  $('resText').textContent = '(' + queue.length + '/' + cap() + ' used)';
}

function canEdit() { return state === 'playing' && !running; }

function addCommand(name) {
  if (!canEdit()) return;
  if (queue.length >= cap()) {
    setStatus('Resource cap reached! Remove a card before adding another.', 'bad');
    SFX.bump();
    return;
  }
  queue.push(name);
  if (!timerOn) { timerOn = true; setStatus('Timer started. Follow the dotted line to plan your route!'); }
  SFX.add();
  renderQueue(); updateHUD();
}
function removeCommand(i) { if (!canEdit()) return; queue.splice(i, 1); SFX.remove(); renderQueue(); updateHUD(); }
function moveCommand(from, to) {
  if (!canEdit() || from < 0 || from >= queue.length) return;
  to = Math.max(0, Math.min(queue.length - 1, to));
  const [c] = queue.splice(from, 1);
  queue.splice(to, 0, c);
  SFX.click();
  renderQueue();
}
function undo() { if (canEdit() && queue.length) { queue.pop(); SFX.remove(); renderQueue(); updateHUD(); } }

function renderQueue() {
  const box = $('queue');
  box.innerHTML = '';
  const cur = (running && steps[stepIdx]) ? steps[stepIdx].card : -1;
  for (let i = 0; i < cap(); i++) {
    if (i < queue.length) {
      const card = document.createElement('div');
      card.className = 'card' + (CARDS[queue[i]].repeat ? ' loop' : '');
      if (running && i === cur) card.classList.add('running');
      if (running && i < cur) card.classList.add('done');
      card.title = queue[i];
      card.textContent = CARDS[queue[i]].icon;
      card.draggable = canEdit();

      card.addEventListener('dragstart', e => { dragIdx = i; e.dataTransfer.setData('text/plain', String(i)); });
      card.addEventListener('dragover', e => e.preventDefault());
      card.addEventListener('drop', e => { e.preventDefault(); moveCommand(dragIdx, i); dragIdx = -1; });

      if (canEdit()) {
        card.appendChild(makeBtn('x', '\u00D7', () => removeCommand(i)));
        if (i > 0) card.appendChild(makeBtn('l', '\u2039', () => moveCommand(i, i - 1)));
        if (i < queue.length - 1) card.appendChild(makeBtn('r', '\u203A', () => moveCommand(i, i + 1)));
      }
      box.appendChild(card);
    } else {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.addEventListener('dragover', e => e.preventDefault());
      slot.addEventListener('drop', e => { e.preventDefault(); moveCommand(dragIdx, queue.length); dragIdx = -1; });
      box.appendChild(slot);
    }
  }
  const busy = !canEdit();
  document.querySelectorAll('.cmd').forEach(b => b.disabled = busy);
  $('btnUndo').disabled = busy;
  $('btnClear').disabled = busy;
  $('btnExecute').disabled = busy;
  computePreview();
}

function makeBtn(cls, text, fn) {
  const b = document.createElement('button');
  b.className = cls; b.textContent = text;
  b.addEventListener('click', e => { e.stopPropagation(); fn(); });
  return b;
}

function computePreview() {
  preview = null;
  if (!queue.length) return;
  let st = { x: RT.start.x, y: RT.start.y, sw: 0, tick: 0 };
  const path = [{ x: st.x, y: st.y }], marks = [];
  let end = 'none';
  for (const s of buildSteps(queue)) {
    const o = stepRules(RT, st, s.dir);
    if (o.blocked) { marks.push({ x: st.x, y: st.y, dir: s.dir }); st = o.st; continue; }   // bump
    path.push({ x: o.nx, y: o.ny });
    if (o.died) { end = 'dead'; break; }
    if (o.teleport) path.push({ x: o.teleport.x, y: o.teleport.y, jump: true });
    st = o.st;
    if (o.won) { end = 'won'; break; }
  }
  preview = { path, marks, end };
}

function burst(gx, gy, color, n) {
  for (let i = 0; i < (n || 18); i++) {
    const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 150;
    particles.push({ x: gx * CELL + CELL / 2, y: gy * CELL + CELL / 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
                     life: 0.5 + Math.random() * 0.4, max: 0.9, size: 2 + Math.random() * 3, color });
  }
}
function ring(gx, gy, color) { rings.push({ x: gx * CELL + CELL / 2, y: gy * CELL + CELL / 2, r: 8, life: 0.5, color }); }
function floatText(text, gx, gy, color) {
  floaters.push({ text, x: gx * CELL + CELL / 2, y: gy * CELL + 10, life: 1.2, color });
}

function execute() {
  if (!canEdit()) return;
  if (queue.length === 0) { setStatus('Add at least one command card first.', 'bad'); return; }
  resetRobot();
  timerOn = true;
  steps = buildSteps(queue);
  running = true; stepIdx = 0;
  setStatus('Executing protocol...');
  beginStep();
}

function beginStep() {
  const s = steps[stepIdx];
  const out = stepRules(RT, sim, s.dir);
  anim = { out, dir: s.dir, t: 0 };
  if (s.dir) robot.face = s.dir;
  if (out.blocked) {
    flash = 0.25; shake = 0.5;
    SFX.bump();
    const msg = out.nothing ? 'NOTHING TO REPEAT' : (out.locked ? 'LOCKED' : 'BLOCKED');
    floatText(msg, robot.x, robot.y, '#ff3355');
    setStatus(out.nothing ? 'A repeat card needs a move card before it.' :
              out.locked ? 'Destination is locked! Activate all switches first.' : 'Collision! A wall blocked the robot.', 'bad');
  } else {
    SFX.step();
  }
  renderQueue();
}

function endStep() {
  const out = anim.out;
  anim = null;
  if (!out.blocked) { robot.x = out.nx; robot.y = out.ny; }
  robot.drawX = robot.x; robot.drawY = robot.y;
  sim = out.st;                       

  if (out.died === 'firewall') {
    burst(robot.x, robot.y, '#ff3355', 44); burst(robot.x, robot.y, '#ffb300', 18);
    ring(robot.x, robot.y, '#ff3355'); shake = 1; SFX.boom();
    floatText('FIREWALL!', robot.x, robot.y, '#ff3355');
    failRun('Firewall hit! Robot destroyed.');
    return;
  }
  if (out.died === 'laser') {
    burst(robot.x, robot.y, '#ff3355', 30); ring(robot.x, robot.y, '#ff3355'); shake = 0.8; SFX.laser();
    floatText('LASER!', robot.x, robot.y, '#ff3355');
    failRun('Zapped by a laser gate! Watch the countdown number.');
    return;
  }
  if (out.switchIdx >= 0) {
    burst(robot.x, robot.y, '#22ff88'); ring(robot.x, robot.y, '#22ff88'); SFX.sw();
    floatText('SWITCH ON', robot.x, robot.y, '#22ff88');
    setStatus(allSwitchesOn() ? 'All switches online! Destination unlocked.' : 'Switch activated! Find the rest.', 'good');
  }
  if (out.teleport) {
    ring(robot.x, robot.y, '#c04bff'); burst(robot.x, robot.y, '#c04bff', 14);
    robot.x = out.teleport.x; robot.y = out.teleport.y;
    robot.drawX = robot.x; robot.drawY = robot.y;
    ring(robot.x, robot.y, '#c04bff'); burst(robot.x, robot.y, '#c04bff', 14);
    SFX.tele();
    floatText('TELEPORT', robot.x, robot.y, '#c04bff');
  }
  if (out.won) { completeLevel(); return; }

  stepIdx++;
  if (stepIdx < steps.length) beginStep();
  else failRun('Program ended before reaching the destination.');
}
