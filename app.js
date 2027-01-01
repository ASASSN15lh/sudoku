// The page: draws the grid, takes input, saves the game in this browser.
{
  const $ = id => document.getElementById(id);
  const KEY = 'sudoku-game', LOOK = 'sudoku-look', LIMIT = 3;
  const load = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } };

  // game: level, puzzle, solution, val[81], marks[81] (bitmasks), past (undo steps), mistakes, time (ms), hints
  let game = null, at = 40, pencil = false, making = false;
  let hint = null, shown = false; // the open hint, and whether its answer is showing

  // Squares selected together for pencilling. tapping: a long hold started the
  // selection, so plain taps add and remove squares until Done.
  let group = new Set(), tapping = false;

  const board = $('board'), cells = [];
  for (let r = 0; r < 9; r++) {
    const row = document.createElement('div');
    row.setAttribute('role', 'row');
    for (let c = 0; c < 9; c++) {
      const b = document.createElement('button'), i = r * 9 + c;
      b.type = 'button';
      b.setAttribute('role', 'gridcell');
      b.base = [c === 8 ? 're' : c % 3 === 2 ? 'r' : '', r === 8 ? 'be' : r % 3 === 2 ? 'b' : ''].join(' ');
      let timer = 0, held = false, from = null;
      const stop = () => clearTimeout(timer);
      b.onpointerdown = e => {
        held = false;
        if (e.pointerType === 'mouse') return;
        from = [e.clientX, e.clientY];
        stop();
        timer = setTimeout(() => {
          held = true;
          if (!tapping) group.clear();
          toggle(i, true);
          try { navigator.vibrate?.(20); } catch { /* not allowed here */ }
        }, 400);
      };
      b.onpointermove = e => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 10) stop(); };
      b.onpointerup = b.onpointercancel = b.onpointerleave = stop;
      b.onclick = e => {
        if (held) { held = false; return; } // the end of a long hold
        if (tapping) return toggle(i, true);
        if (e.ctrlKey || e.metaKey) {
          if (!group.size && game && !game.val[at] && at !== i) group.add(at);
          return toggle(i, false);
        }
        group.clear();
        at = i;
        draw();
      };
      row.append(b);
      cells.push(b);
    }
    board.append(row);
  }
  board.oncontextmenu = e => e.preventDefault(); // a long hold would open a menu
  for (let d = 1; d <= 9; d++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = d;
    b.onclick = () => enter(d);
    $('pad').append(b);
  }

  const digits = m => [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(d => m >> (d - 1) & 1);
  const solved = () => game && game.val.every((v, i) => v === game.solution[i]);

  const failed = () => game && game.mistakes >= LIMIT;
  // A right number, given or entered, can't be changed any more.
  const locked = i => game.val[i] > 0 && game.val[i] === game.solution[i];
  const finished = d => game.val.filter((v, i) => v === d && locked(i)).length === 9;
  const undoable = step => step[5] || !locked(step[0]);
  const over = () => making || !game || solved() || failed();

  function clock() {
    const s = Math.floor(game.time / 1000), two = n => String(n).padStart(2, '0');
    const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    return (h ? h + ':' + two(m) : m) + ':' + two(s % 60);
  }

  function draw() {
    if (!game) return;
    const look = hint ? (shown ? hint.cells : hint.area) : [], aim = hint && shown ? hint.aim : [];
    const out = new Map(hint && shown ? hint.removed : []);
    const done = solved(), chosen = game.val[at];
    cells.forEach((b, i) => {
      const v = game.val[i], given = game.puzzle[i] > 0, marks = digits(game.marks[i]);
      const wrong = v > 0 && v !== game.solution[i];
      b.className = [b.base, given && 'given', wrong && 'wrong', look.includes(i) && 'look', aim.includes(i) && 'aim',
        group.size ? group.has(i) && 'pick' : i === at ? 'pick' : chosen && (v === chosen || !v && marks.includes(chosen)) ? 'same' : Sudoku.peers[at].includes(i) && 'near'].filter(Boolean).join(' ');
      b.tabIndex = i === at ? 0 : -1;
      b.setAttribute('aria-selected', group.size ? group.has(i) : i === at);
      b.setAttribute('aria-label', `Row ${Math.floor(i / 9) + 1}, column ${i % 9 + 1}, ` +
        (v ? v + (given ? ', given' : wrong ? ', wrong' : '') : marks.length ? 'pencilled ' + marks.join(' ') : 'empty'));
      if (v || !marks.length) b.textContent = v || '';
      else {
        const m = document.createElement('span');
        m.className = 'marks';
        for (let d = 1; d <= 9; d++) {
          const s = document.createElement('span');
          s.textContent = marks.includes(d) ? d : '';
          if (d === chosen && marks.includes(d)) s.className = 'hit';
          if (marks.includes(d) && out.get(i) >> (d - 1) & 1) s.className = 'out';
          m.append(s);
        }
        b.replaceChildren(m);
      }
    });
    $('level').textContent = Sudoku.LEVELS[game.level].name;
    $('mode').textContent = pencil ? 'on' : 'off';
    $('pencil').setAttribute('aria-pressed', pencil);
    document.body.classList.toggle('pencil', pencil || group.size > 0);
    $('multi').hidden = !group.size;
    $('multi-text').textContent = `${group.size} square${group.size > 1 ? 's' : ''} selected. Numbers are pencilled into all of them.`;
    $('undo').disabled = !game.past.some(undoable) || done || failed();
    $('status').textContent = done ? `Solved in ${clock()}${game.hints ? ` with ${game.hints} hint${game.hints > 1 ? 's' : ''}` : ''}. Well done!` : failed() ? 'Puzzle failed: 3 mistakes.' : `Mistakes: ${game.mistakes} of ${LIMIT}`;
    [...$('pad').children].forEach((b, i) => { b.disabled = finished(i + 1); });
    $('time').textContent = clock();
    $('time').hidden = done;
    $('ask').disabled = done || failed();
    $('hint').hidden = !hint;
    if (hint) {
      const text = shown ? hint.full : hint.nudge;
      if ($('hint-text').textContent !== text) $('hint-text').textContent = text;
      $('hint-do').textContent = shown ? hint.action : 'Show me';
    }
  }

  // Only empty squares can hold pencil marks, so only those can join.
  function toggle(i, byTouch) {
    if (over() || game.val[i]) return;
    hint = null;
    if (group.has(i)) group.delete(i); else group.add(i);
    tapping = byTouch && group.size > 0;
    at = group.has(i) || !group.size ? i : [...group].pop();
    if (!tapping && group.size === 1) group.clear(); // back to one plain square
    draw();
  }
  function ungroup() {
    group.clear();
    tapping = false;
  }
  // Changes the marks of every selected square as one undo step.
  function markAll(to) {
    if (over()) return;
    const marks = game.marks.map((m, i) => group.has(i) && !game.val[i] ? to(m) : m);
    if (marks.every((m, i) => m === game.marks[i])) return;
    hint = null;
    game.past.push([at, game.val[at], game.marks[at], null, null, game.marks]);
    game.marks = marks;
    save(KEY, game);
    draw();
  }

  function change(val, marks) {
    if (over() || locked(at)) return;
    if (val === game.val[at] && marks === game.marks[at]) return;
    hint = null;
    // Every wrong number entered counts, and undoing it does not take the mistake back.
    if (val && val !== game.val[at] && val !== game.solution[at]) game.mistakes++;
    // A right number clears its pencil marks from the same row, column and box.
    const bit = val && val === game.solution[at] ? 1 << (val - 1) : 0;
    game.past.push([at, game.val[at], game.marks[at]]);
    for (const i of Sudoku.peers[at]) game.marks[i] &= ~bit;
    game.val[at] = val;
    game.marks[at] = marks;
    save(KEY, game);
    draw();
    if (failed()) openPicker();
  }
  function enter(d) {
    if (!game || finished(d)) return;
    if (group.size) {
      const bit = 1 << (d - 1), all = [...group].every(i => game.val[i] || game.marks[i] & bit);
      return markAll(m => all ? m & ~bit : m | bit);
    }
    if (!pencil) change(game.val[at] === d ? 0 : d, game.marks[at]);
    else if (!game.val[at]) change(0, game.marks[at] ^ 1 << (d - 1));
  }
  // The first erase removes a number and brings back its pencil marks; the next clears those.
  const erase = () => group.size ? markAll(() => 0) : game && change(0, game.val[at] ? game.marks[at] : 0);
  function undo() {
    if (over()) return;
    hint = null;
    const state = () => JSON.stringify([game.val, game.marks]), before = state();
    // Steps in squares that are locked by now are passed over.
    while (game.past.length && state() === before) {
      const step = game.past.pop(), [i, v, m, , , all] = step;
      if (!undoable(step)) continue;
      if (all) game.marks = all.slice(); // a hint changed several squares at once
      else {
        game.val[i] = v;
        game.marks[i] = m;
      }
      // Old marks must not come back where a number entered since rules them out.
      game.val.forEach((d, c) => {
        if (locked(c) && !game.puzzle[c]) for (const p of Sudoku.peers[c]) game.marks[p] &= ~(1 << (d - 1));
      });
      if (!group.size) at = i;
    }
    save(KEY, game);
    draw();
  }
  function ask() {
    if (over() || hint) return;
    ungroup();
    hint = Hint.next(game);
    shown = false;
    game.hints++;
    save(KEY, game);
    draw();
    $('hint').scrollIntoView({ block: 'nearest' });
  }
  // First press shows the reasoning, the second carries it out.
  function follow() {
    if (over() || !hint) return;
    const h = hint;
    if (!shown) {
      shown = true;
      draw();
      $('hint').scrollIntoView({ block: 'nearest' });
      return;
    }
    if (h.cell !== undefined) at = h.cell;
    if (h.marks) {
      game.past.push([at, game.val[at], game.marks[at], null, null, game.marks]);
      game.marks = h.marks;
      hint = null;
      save(KEY, game);
      draw();
    } else change(h.val, game.marks[at]);
  }
  const dismiss = () => { hint = null; draw(); };

  const flip = () => { pencil = !pencil; draw(); };

  async function start(level) {
    if (making) return;
    making = true;
    $('status').textContent = 'Making a puzzle…';
    let made = null;
    while (!made) {
      await new Promise(r => setTimeout(r));
      const until = performance.now() + 40;
      while (!made && performance.now() < until) made = Sudoku.attempt(level);
    }
    making = false;
    begin(made);
  }
  function begin({ level, puzzle, solution }) {
    game = { level, puzzle, solution, val: puzzle.slice(), marks: Array(81).fill(0), past: [], mistakes: 0, time: 0, hints: 0 };
    at = game.val.indexOf(0);
    pencil = false;
    ungroup();
    hint = null;
    save(KEY, game);
    draw();
  }

  for (const [id, l] of Object.entries(Sudoku.LEVELS)) {
    const b = document.createElement('button'), name = document.createElement('b'), about = document.createElement('span');
    b.type = 'button';
    name.textContent = l.name;
    about.textContent = l.about;
    b.append(name, about);
    b.onclick = () => { $('picker').close(); start(id); };
    $('levels').append(b);
  }
  function openPicker() {
    if (making) return;
    $('pick').textContent = failed() ? 'Puzzle failed' : 'New game';
    $('warn').textContent = failed() ? 'That was your third mistake. Try again or pick a new puzzle.' : 'This replaces your current game.';
    $('warn').hidden = !failed() && (!game || solved() || !game.past.length && game.val.every((v, i) => v === game.puzzle[i]));
    $('cancel').textContent = failed() ? 'Look at the grid' : 'Keep playing';
    $('picker').showModal();
  }
  $('new').onclick = openPicker;
  $('restart').onclick = () => { $('picker').close(); begin(game); };
  $('cancel').onclick = () => $('picker').close();
  $('pencil').onclick = flip;
  $('undo').onclick = undo;
  $('erase').onclick = erase;
  $('ask').onclick = ask;
  $('hint-do').onclick = follow;
  $('hint-close').onclick = dismiss;
  $('multi-done').onclick = () => { ungroup(); draw(); };

  function look(l) {
    document.documentElement.dataset.look = l;
    $('theme').textContent = l === 'dark' ? 'Light' : 'Dark';
    $('theme').setAttribute('aria-label', l === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  }
  $('theme').onclick = () => {
    const l = document.documentElement.dataset.look === 'dark' ? 'light' : 'dark';
    look(l);
    save(LOOK, l);
  };

  addEventListener('keydown', e => {
    if ($('picker').open || !game) return;
    const k = e.key.toLowerCase();
    // The top row by position, since on AZERTY those keys give & é " and so on without Shift.
    const top = /^Digit(\d)$/.exec(e.code)?.[1];
    if (e.ctrlKey || e.metaKey) {
      if (k === 'z') { e.preventDefault(); undo(); }
      return;
    }
    if (e.altKey) return;
    const r = Math.floor(at / 9), c = at % 9;
    const to = { arrowup: (r + 8) % 9 * 9 + c, arrowdown: (r + 1) % 9 * 9 + c, arrowleft: r * 9 + (c + 8) % 9, arrowright: r * 9 + (c + 1) % 9 }[k];
    if (to !== undefined) { ungroup(); at = to; draw(); cells[at].focus(); }
    else if (top > 0 || /^[1-9]$/.test(k)) enter(+(top || k));
    else if (k === 'backspace' || k === 'delete' || k === '0' || top === '0') erase();
    else if (k === 'p') flip();
    else if (k === 'h') hint ? follow() : ask();
    else if (k === 'escape' && hint) dismiss();
    else if (k === 'escape' && group.size) { ungroup(); draw(); }
    else return;
    e.preventDefault();
  });

  // The timer runs only while the game is on screen and unfinished. A long gap
  // between ticks means the device slept, so it is not counted.
  let last = performance.now(), ticks = 0;
  setInterval(() => {
    const now = performance.now(), gap = now - last;
    last = now;
    if (over() || document.hidden || $('picker').open || gap > 3000) return;
    game.time += gap;
    $('time').textContent = clock();
    if (++ticks % 10 === 0) save(KEY, game);
  }, 500);
  document.addEventListener('visibilitychange', () => { if (document.hidden && game) save(KEY, game); });

  // Lets the installed app open without internet. Not available in every place
  // the page can be shown, and the game works without it.
  if (location.protocol.startsWith('http')) {
    try { navigator.serviceWorker?.register('sw.js').catch(() => {}); } catch { /* blocked here */ }
  }

  look(load(LOOK) === 'light' ? 'light' : 'dark');
  const old = load(KEY);
  if (old && Sudoku.LEVELS[old.level] && old.val?.length === 81) {
    game = old;
    game.mistakes ??= 0; // games saved before mistakes and time were counted
    game.time ??= 0;
    game.hints ??= 0;
    at = Math.max(0, game.val.indexOf(0));
    draw();
  } else start('easy');
}
