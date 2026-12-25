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

function failRun(msg) {
  integrity--;
  flash = 0.6;
  updateHUD();
  if (integrity <= 0) { lose('Integrity depleted. The network rejected your robot.'); return; }
  resetRobot();
  setStatus(msg + ' Integrity left: ' + integrity + '. Your cards are kept - tweak them and try again.', 'bad');
  renderQueue();
}

function completeLevel() {
  running = false; state = 'between';
  burst(robot.x, robot.y, '#22ff88', 50); ring(robot.x, robot.y, '#22ff88'); SFX.win();
  const def = LEVELS[levelIndex];

  const used = queue.length;
  const needTime = Math.ceil(def.time * TIME_STAR_FRACTION);
  const starCards = used <= def.par;
  const starTime = Math.ceil(timeLeft) >= needTime;
  const starLives = integrity === START_INTEGRITY;
  const stars = (starCards ? 1 : 0) + (starTime ? 1 : 0) + (starLives ? 1 : 0);
  totalStars += stars;

  const timeBonus = Math.ceil(timeLeft) * 10;
  const resBonus = (cap() - used) * 50;
  const lifeBonus = integrity * 100;
  const starBonus = stars * 150;
  const gained = def.base + timeBonus + resBonus + lifeBonus + starBonus;
  score += gained;
  const isBest = saveBest();
  updateHUD(); renderQueue();

  const row = (ok, label, value) =>
    '<tr class="' + (ok ? 'ok' : 'miss') + '"><td>' + label + '</td><td>' + value + '</td><td>' + (ok ? '\u2605' : '\u2606') + '</td></tr>';
  let starsHtml = '<div class="stars">';
  for (let i = 0; i < 3; i++) starsHtml += '<span class="' + (i < stars ? 'on' : '') + '">' + (i < stars ? '\u2605' : '\u2606') + '</span>';
  starsHtml += '</div>';
  const table = '<table class="sum">' +
    row(starCards, 'Cards used', used + ' (optimal: ' + def.par + ')') +
    row(starTime, 'Time remaining', Math.ceil(timeLeft) + 's (need ' + needTime + 's)') +
    row(starLives, 'Integrity kept', integrity + ' / ' + START_INTEGRITY) +
    '</table>';
  const points = '<div class="points"><b>+' + gained + ' points</b> (total ' + score + ')<br><small>Base ' + def.base +
    ' + Time ' + timeBonus + ' + Resources ' + resBonus + ' + Integrity ' + lifeBonus + ' + Stars ' + starBonus + '</small>' +
    (isBest ? '<br><span class="newbest">NEW BEST SCORE!</span>' : '') + '</div>';
  floatText('+' + gained, robot.x, robot.y, '#22ff88');
  for (let i = 0; i < stars; i++) SFX.star(i);

  if (levelIndex < LEVELS.length - 1) {
    showOverlay('LEVEL COMPLETE', starsHtml + table + points, 'win',
      [{ label: 'Next Level', fn: () => loadLevel(levelIndex + 1) }]);
  } else {
    showOverlay('NETWORK SECURED', starsHtml + table + points +
      '<div class="points">Final score <b>' + score + '</b> &middot; Total stars <b>' + totalStars + '/' + (LEVELS.length * 3) + '</b></div>', 'win',
      [{ label: 'Play Again', fn: startGame }, { label: 'Main Menu', fn: goHome, cls: '' }]);
  }
}

function lose(reason) {
  running = false; anim = null; state = 'over';
  SFX.lose(); shake = 1;
  const isBest = saveBest();
  updateHUD(); renderQueue();
  showOverlay('GAME OVER', reason + '<br>Score: <b>' + score + '</b>' + (isBest ? '<br><span class="newbest">NEW BEST SCORE!</span>' : ''), 'lose',
    [{ label: 'Play Again', fn: startGame }, { label: 'Main Menu', fn: goHome, cls: '' }]);
}

function showOverlay(title, html, cls, buttons) {
  $('ovTitle').textContent = title;
  $('ovText').innerHTML = html;
  $('overlayBox').className = cls || '';
  const bar = $('ovButtons');
  bar.innerHTML = '';
  buttons.forEach(b => {
    const btn = document.createElement('button');
    btn.textContent = b.label;
    btn.className = (b.cls !== undefined) ? b.cls : 'primary';
    btn.addEventListener('click', b.fn);
    bar.appendChild(btn);
  });
  $('overlay').classList.remove('hidden');
}
function hideOverlay() { $('overlay').classList.add('hidden'); }

function showTitle() {
  state = 'menu';                      
  running = false; anim = null; helpPaused = false;
  hideOverlay();
  $('titleBest').textContent = best;
  document.body.classList.add('on-title');
}
function beginFromTitle() {
  document.body.classList.remove('on-title');
  startGame();                         
}
function goHome() { showTitle(); }
const onTitle = () => document.body.classList.contains('on-title');

function openHelp() {
  if (state === 'playing') { state = 'paused'; helpPaused = true; }   
  $('helpModal').classList.remove('hidden');
}
function closeHelp() {
  $('helpModal').classList.add('hidden');
  if (helpPaused) { helpPaused = false; state = 'playing'; renderQueue(); }
}
const helpOpen = () => !$('helpModal').classList.contains('hidden');

function update(dt) {
  const s = dt / 1000;
  clock += dt;
  flash = Math.max(0, flash - s);
  shake = Math.max(0, shake - s * 2.5);
  bannerT = Math.max(0, bannerT - s);

  rain.forEach(r => { r.y += r.speed * s; if (r.y > VH + 40) r.y = -20; });
  particles.forEach(p => { p.x += p.vx * s; p.y += p.vy * s; p.life -= s; });
  particles = particles.filter(p => p.life > 0);
  rings.forEach(r => { r.r += 130 * s; r.life -= s; });
  rings = rings.filter(r => r.life > 0);
  floaters.forEach(f => { f.y -= 30 * s; f.life -= s; });
  floaters = floaters.filter(f => f.life > 0);
  trail.forEach(t => { t.life -= s; });
  trail = trail.filter(t => t.life > 0);

  if (state !== 'playing') return;

  if (timerOn) timeLeft -= s;       
  if (timeLeft <= 0) { timeLeft = 0; updateHUD(); lose('Time expired. The network locked you out.'); return; }

  if (running && anim) {
    anim.t += dt;
    const p = Math.min(anim.t / stepMs, 1);
    const out = anim.out;
    if (out.blocked) {                         
      if (anim.dir) {
        const c = COMMANDS[anim.dir], bump = Math.sin(p * Math.PI) * 0.15;
        robot.drawX = robot.x + c.dx * bump;
        robot.drawY = robot.y + c.dy * bump;
      }
    } else {                                   
      const e = p * p * (3 - 2 * p);          
      robot.drawX = lerp(robot.x, out.nx, e);
      robot.drawY = lerp(robot.y, out.ny, e);
      trail.push({ x: robot.drawX, y: robot.drawY, life: 0.4 });
    }
    if (p >= 1) endStep();
  }
  updateHUD();
}

function draw() {
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);     // draw in 480x420 units, shown sharp on a 960x840 canvas
  ctx.clearRect(0, 0, VW, VH);
  ctx.fillStyle = '#040815';
  ctx.fillRect(0, 0, VW, VH);

  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 10, (Math.random() - 0.5) * shake * 10);

  ctx.font = '12px monospace';
  rain.forEach((r, i) => {
    for (let k = 0; k < 5; k++) {
      ctx.fillStyle = 'rgba(0,229,255,' + (0.28 - k * 0.05) + ')';
      ctx.fillText(((i + k + Math.floor(clock / 400)) % 2) ? '1' : '0', i * 20 + 4, r.y - k * 14);
    }
  });

  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(x, y, RT.tiles[y][x]);

  drawPreview();

  trail.forEach(t => {
    ctx.globalAlpha = Math.max(0, t.life / 0.4) * 0.45;
    ctx.fillStyle = '#00e5ff';
    ctx.shadowColor = '#00e5ff'; ctx.shadowBlur = 10;
    ctx.fillRect(t.x * CELL + 21, t.y * CELL + 21, 18, 18);
  });
  ctx.globalAlpha = 1; ctx.shadowBlur = 0;

  drawRobot();

  rings.forEach(r => {
    ctx.globalAlpha = Math.max(0, r.life / 0.5);
    ctx.strokeStyle = r.color; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
  });
 
  particles.forEach(p => {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  });
  ctx.globalAlpha = 1;

  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  floaters.forEach(f => {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.fillStyle = f.color;
    ctx.shadowColor = f.color; ctx.shadowBlur = 8;
    ctx.fillText(f.text, f.x, f.y);
  });
  ctx.shadowBlur = 0; ctx.globalAlpha = 1; ctx.textAlign = 'left';

  ctx.restore();

  const sy = (clock / 12) % VH;
  ctx.fillStyle = 'rgba(0,229,255,0.05)';
  ctx.fillRect(0, sy, VW, 3);

  if (bannerT > 0 && state === 'playing') {
    ctx.globalAlpha = Math.min(1, bannerT);
    ctx.fillStyle = 'rgba(2,5,15,0.78)';
    ctx.fillRect(0, 170, VW, 70);
    ctx.fillStyle = '#00e5ff';
    ctx.shadowColor = '#00e5ff'; ctx.shadowBlur = 14;
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(LEVELS[levelIndex].title, VW / 2, 213);
    ctx.shadowBlur = 0; ctx.textAlign = 'left'; ctx.globalAlpha = 1;
  }

  if (flash > 0) {
    ctx.fillStyle = 'rgba(255,51,85,' + Math.min(0.35, flash * 0.6) + ')';
    ctx.fillRect(0, 0, VW, VH);
  }
}

function drawPreview() {
  if (!preview || !canEdit()) return;
  const H = CELL / 2, pulse = 0.5 + 0.5 * Math.sin(clock / 220);
  const col = preview.end === 'won' ? '#22ff88' : preview.end === 'dead' ? '#ff3355' : '#00e5ff';
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 12;
  ctx.lineWidth = 5; ctx.setLineDash([1, 10]); ctx.lineDashOffset = -clock / 40;   // marching dots
  ctx.beginPath();
  preview.path.forEach((p, i) => {
    const X = p.x * CELL + H, Y = p.y * CELL + H;
    if (i === 0 || p.jump) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);               // teleports break the line
  });
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = '#c04bff'; ctx.lineWidth = 2;
  preview.path.forEach(p => { if (p.jump) { ctx.beginPath(); ctx.arc(p.x * CELL + H, p.y * CELL + H, 10, 0, Math.PI * 2); ctx.stroke(); } });

  ctx.strokeStyle = '#ff3355'; ctx.lineWidth = 3;
  preview.marks.forEach(m => {
    if (!m.dir) return;
    const c = COMMANDS[m.dir], X = m.x * CELL + H + c.dx * 24, Y = m.y * CELL + H + c.dy * 24;
    ctx.beginPath(); ctx.moveTo(X - 5, Y - 5); ctx.lineTo(X + 5, Y + 5); ctx.moveTo(X + 5, Y - 5); ctx.lineTo(X - 5, Y + 5); ctx.stroke();
  });

  const e = preview.path[preview.path.length - 1];
  ctx.strokeStyle = col; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(e.x * CELL + H, e.y * CELL + H, 11 + pulse * 4, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function drawTile(x, y, ch) {
  const px = x * CELL, py = y * CELL;
  const cx = px + CELL / 2, cy = py + CELL / 2;
  const pulse = 0.5 + 0.5 * Math.sin(clock / 300);

  if (ch === '#') {                                   
    ctx.fillStyle = '#10183a';
    ctx.fillRect(px, py, CELL, CELL);
    ctx.strokeStyle = '#2f6bff'; ctx.lineWidth = 2;
    ctx.strokeRect(px + 5, py + 5, CELL - 10, CELL - 10);
    ctx.strokeStyle = 'rgba(47,107,255,0.45)';
    ctx.beginPath(); ctx.moveTo(px + 5, py + 5); ctx.lineTo(px + CELL - 5, py + CELL - 5); ctx.stroke();
    return;
  }

  ctx.fillStyle = 'rgba(8,18,48,0.82)';
  ctx.fillRect(px, py, CELL, CELL);
  ctx.strokeStyle = 'rgba(0,229,255,0.15)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, CELL - 1, CELL - 1);
  ctx.fillStyle = 'rgba(0,229,255,0.25)';              
  [[4, 4], [CELL - 6, 4], [4, CELL - 6], [CELL - 6, CELL - 6]].forEach(c => ctx.fillRect(px + c[0], py + c[1], 2, 2));

  if (ch === 'X') {                                   
    ctx.fillStyle = 'rgba(255,51,85,' + (0.25 + pulse * 0.2) + ')';
    ctx.fillRect(px + 6, py + 6, CELL - 12, CELL - 12);
    ctx.strokeStyle = '#ff3355'; ctx.lineWidth = 4;
    ctx.shadowColor = '#ff3355'; ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(px + 16, py + 16); ctx.lineTo(px + CELL - 16, py + CELL - 16);
    ctx.moveTo(px + CELL - 16, py + 16); ctx.lineTo(px + 16, py + CELL - 16);
    ctx.stroke();
    ctx.shadowBlur = 0;
  } else if (ch === 'K') {                            
    const on = !!(sim.sw & (1 << RT.swIndex[x + ',' + y]));
    const col = on ? '#22ff88' : '#00e5ff';
    ctx.strokeStyle = col; ctx.lineWidth = 3;
    ctx.shadowColor = col; ctx.shadowBlur = on ? 18 : 6 + pulse * 12;
    ctx.beginPath(); ctx.arc(cx, cy, 14 + (on ? 0 : pulse * 3), 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = on ? col : 'rgba(0,229,255,0.2)';
    ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  } else if (ch === 'D') {                            
    const open = allSwitchesOn();
    const col = open ? '#22ff88' : '#ff3355';
    ctx.fillStyle = open ? 'rgba(34,255,136,' + (0.18 + pulse * 0.22) + ')' : 'rgba(255,51,85,0.2)';
    ctx.fillRect(px + 6, py + 6, CELL - 12, CELL - 12);
    ctx.strokeStyle = col; ctx.lineWidth = 3;
    ctx.shadowColor = col; ctx.shadowBlur = 10 + pulse * 10;
    ctx.strokeRect(px + 8, py + 8, CELL - 16, CELL - 16);
    ctx.shadowBlur = 0;
    ctx.fillStyle = col;
    if (open) {                                      
      ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -clock / 40;
      ctx.beginPath(); ctx.arc(cx, cy, 14, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(cx, cy, 6 + pulse * 2, 0, Math.PI * 2); ctx.fill();
    } else {                                          
      ctx.fillRect(cx - 8, cy - 2, 16, 12);
      ctx.lineWidth = 3; ctx.strokeStyle = col;
      ctx.beginPath(); ctx.arc(cx, cy - 3, 6, Math.PI, 0); ctx.stroke();
    }
  } else if (ch === 'A' || ch === 'B') {              
    const col = '#c04bff';
    ctx.strokeStyle = col; ctx.lineWidth = 2.5;
    ctx.shadowColor = col; ctx.shadowBlur = 12 + pulse * 6;
    for (let i = 0; i < 3; i++) {
      const a = (clock / (280 + i * 90)) * (i % 2 ? -1 : 1);
      ctx.beginPath(); ctx.arc(cx, cy, 6 + i * 6, a, a + Math.PI * 1.4); ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = col; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(ch, cx, cy + 4); ctx.textAlign = 'left';
  } else if (ch === 'L' || ch === 'l') {              
    const on = laserActive(ch, sim.tick);
    const col = '#ff3355';
    ctx.fillStyle = on ? col : '#5a2330';             
    ctx.fillRect(px + 2, py + 8, 6, CELL - 16);
    ctx.fillRect(px + CELL - 8, py + 8, 6, CELL - 16);
    ctx.lineWidth = on ? 4 : 1.5;
    ctx.strokeStyle = on ? col : 'rgba(255,51,85,0.3)';
    if (on) { ctx.shadowColor = col; ctx.shadowBlur = 16; ctx.globalAlpha = 0.75 + 0.25 * Math.sin(clock / 35); }
    else ctx.setLineDash([4, 5]);
    [18, 30, 42].forEach(o => { ctx.beginPath(); ctx.moveTo(px + 9, py + o); ctx.lineTo(px + CELL - 9, py + o); ctx.stroke(); });
    ctx.setLineDash([]); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffd84a'; ctx.font = 'bold 12px sans-serif';   // steps until the next flip
    ctx.fillText(String(2 - (sim.tick % 2)), px + CELL - 20, py + CELL - 5);
  } else if (x === RT.start.x && y === RT.start.y) {  // start marker
    ctx.strokeStyle = 'rgba(0,229,255,0.5)'; ctx.lineWidth = 2;
    ctx.strokeRect(px + 12, py + 12, CELL - 24, CELL - 24);
  }
}

function drawRobot() {
  const cx = robot.drawX * CELL + CELL / 2;
  const bob = Math.sin(clock / 180) * 1.5;
  const cy = robot.drawY * CELL + CELL / 2 + bob;
  const c = COMMANDS[robot.face];

  if (anim && !anim.out.blocked) {
    const fx = cx - c.dx * 20, fy = cy - c.dy * 20;
    const g = ctx.createRadialGradient(fx, fy, 1, fx, fy, 10 + Math.random() * 4);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.4, 'rgba(0,229,255,0.7)');
    g.addColorStop(1, 'rgba(0,229,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(fx, fy, 14, 0, Math.PI * 2); ctx.fill();
  }

  ctx.save();
  ctx.shadowColor = '#00e5ff'; ctx.shadowBlur = 16;

  ctx.strokeStyle = '#00e5ff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx, cy - 16); ctx.lineTo(cx, cy - 24); ctx.stroke();
  ctx.fillStyle = Math.sin(clock / 150) > 0 ? '#22ff88' : '#ff3355';
  ctx.beginPath(); ctx.arc(cx, cy - 25, 3, 0, Math.PI * 2); ctx.fill();

  // body with metallic gradient
  const body = ctx.createLinearGradient(cx, cy - 16, cx, cy + 14);
  body.addColorStop(0, '#1a5aa8'); body.addColorStop(1, '#071a3a');
  ctx.fillStyle = body;
  ctx.strokeStyle = '#00e5ff'; ctx.lineWidth = 3;
  roundRect(cx - 16, cy - 16, 32, 30, 8); ctx.fill(); ctx.stroke();

  // wheels
  ctx.fillStyle = '#00e5ff';
  ctx.fillRect(cx - 18, cy + 10, 10, 6);
  ctx.fillRect(cx + 8, cy + 10, 10, 6);
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#03101f';
  roundRect(cx - 12, cy - 11, 24, 13, 4); ctx.fill();
  ctx.fillStyle = '#22ff88';
  const ex = c.dx * 2.5, ey = c.dy * 2.5;
  ctx.fillRect(cx - 8 + ex, cy - 8 + ey, 5, 6);
  ctx.fillRect(cx + 3 + ex, cy - 8 + ey, 5, 6);
  ctx.restore();
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(now - last, 50);   
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

function setSpeed(fast) {
  stepMs = fast ? 180 : 360;
  $('btnSpeed').textContent = fast ? '2x' : '1x';
}
function setMuted(m) {
  muted = m;
  $('btnSound').innerHTML = muted ? '&#128263; Muted' : '&#128266; Sound';
}

$('btnStart').addEventListener('click', beginFromTitle);
$('btnHow').addEventListener('click', openHelp);
$('btnHome').addEventListener('click', goHome);
document.querySelectorAll('.cmd').forEach(b => b.addEventListener('click', () => addCommand(b.dataset.cmd)));
$('btnExecute').addEventListener('click', execute);
$('btnSpeed').addEventListener('click', () => { setSpeed(stepMs === 360); SFX.click(); });
$('btnUndo').addEventListener('click', undo);
$('btnClear').addEventListener('click', () => { if (canEdit()) { queue = []; SFX.remove(); renderQueue(); updateHUD(); } });
$('btnRestart').addEventListener('click', restartLevel);
$('btnPause').addEventListener('click', togglePause);
$('btnSound').addEventListener('click', () => { setMuted(!muted); SFX.click(); });
$('btnHelp').addEventListener('click', () => (helpOpen() ? closeHelp() : openHelp()));
$('btnHelpClose').addEventListener('click', closeHelp);
$('helpModal').addEventListener('click', e => { if (e.target === $('helpModal')) closeHelp(); });

document.addEventListener('keydown', e => {
  const k = e.key;
  if (k === 'Escape' && helpOpen()) { closeHelp(); return; }
  if (k === 'h' || k === 'H' || k === '?') { helpOpen() ? closeHelp() : openHelp(); return; }
  if (helpOpen()) return;
  if (onTitle()) { if (k === 'Enter') beginFromTitle(); return; }
  if (k === 'm' || k === 'M') { setMuted(!muted); return; }
  if (k === 'p' || k === 'P') { togglePause(); return; }
  if (state !== 'playing') return;
  const map = { ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT' };
  if (map[k]) { e.preventDefault(); addCommand(map[k]); }
  else if (k === 'Enter') { e.preventDefault(); execute(); }
  else if (k === 'Backspace') { e.preventDefault(); undo(); }
});

resetRobot();
renderQueue();
updateHUD();
showTitle();
requestAnimationFrame(loop);