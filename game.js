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
