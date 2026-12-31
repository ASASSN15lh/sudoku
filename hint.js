// Works out the next hint from the player's own grid and pencil marks.
(function (root) {
  const S = typeof module !== 'undefined' ? require('./engine.js') : root.Sudoku;
  const digits = m => [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(d => m >> (d - 1) & 1);
  const and = a => a.length < 2 ? String(a[0]) : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const where = c => `row ${Math.floor(c / 9) + 1}, column ${c % 9 + 1}`;
  const BOXES = ['top left', 'top middle', 'top right', 'middle left', 'centre', 'middle right', 'bottom left', 'bottom middle', 'bottom right'];
  const unitName = u => {
    const i = S.units.indexOf(u), n = Math.floor(i / 3);
    return i % 3 === 2 ? `the ${BOXES[n]} box` : `${i % 3 ? 'column' : 'row'} ${n + 1}`;
  };
  const boxOf = c => S.units.find((u, i) => i % 3 === 2 && u.includes(c));
  const COUNT = { 2: 'two', 3: 'three' };

  // A hint has: nudge and full (the two texts), area (squares ringed with the
  // nudge), cells and aim (ringed and filled with the full text), removed (marks
  // to strike out), action (the button) and what it does: cell with val, or marks.
  const make = h => ({ cells: [], aim: [], removed: [], ...h });

  function single(s) {
    const boxesFirst = [...S.units].sort((a, b) => (S.units.indexOf(b) % 3 === 2) - (S.units.indexOf(a) % 3 === 2));
    for (const u of boxesFirst) for (let d = 1; d <= 9; d++) {
      const at = u.filter(c => s.cand[c] >> (d - 1) & 1);
      if (at.length === 1) return { cell: at[0], d, unit: u };
    }
    for (let c = 0; c < 81; c++) {
      const ds = digits(s.cand[c]);
      if (!s.val[c] && ds.length === 1) return { cell: c, d: ds[0] };
    }
    return null;
  }

  function explain(w) {
    const ds = digits(w.bits), n = w.cells.length, u = w.units && unitName(w.units[0]);
    if (w.name === 'locked') {
      const v = unitName(w.units[1]);
      return [`Look at where ${ds[0]} can go in ${u}.`,
        `In ${u}, ${ds[0]} only fits in the ringed squares, and those are all in ${v}. So ${ds[0]} can't go anywhere else in ${v}.`, w.units[0]];
    }
    if (w.name === 'naked') return [`Look for ${COUNT[n]} squares in ${u} that share the same ${COUNT[n]} numbers.`,
      `The ${COUNT[n]} ringed squares in ${u} can only hold ${and(ds)}. They use those numbers up, so no other square in ${u} can have them.`, w.units[0]];
    if (w.name === 'hidden') return [`Look for ${COUNT[n]} numbers in ${u} that only fit in the same ${COUNT[n]} squares.`,
      `In ${u}, ${and(ds)} only fit in the ${COUNT[n]} ringed squares. So those squares can't hold any other number.`, w.units[0]];
    if (w.name === 'fish') {
      const [a, b] = w.byRow ? ['rows', 'columns'] : ['columns', 'rows'];
      const lines = and(w.lines.map(x => x + 1)), across = and(w.across.map(x => x + 1));
      return [`Look at where ${ds[0]} can go in ${a} ${lines}.`,
        `In ${a} ${lines}, ${ds[0]} only fits in ${b} ${across}. Those ${a} will use up the ${ds[0]} in each of these ${b}, so it can't go elsewhere in them. This is called ${w.lines.length === 2 ? 'an X-wing' : 'a swordfish'}.`, w.cells];
    }
    if (w.name === 'wing') return ['Look at these three squares, which have two possible numbers each.',
      `Whichever number goes in ${where(w.cells[0])}, one of the other two ringed squares must be ${ds[0]}. So a square that shares a row, column or box with both of them can't be ${ds[0]}. This is called an XY-wing.`, w.cells];
    return [`Try a what-if on the square at ${where(w.cells[0])}.`,
      `Suppose ${where(w.cells[0])} were ${ds[0]}. Fill in the numbers that follow from it, and you end up with a square or number that has no place left. So it can't be ${ds[0]}.`, w.cells];
  }

  function next({ val, marks, solution }) {
    const wrong = val.findIndex((v, c) => v && v !== solution[c]);
    if (wrong >= 0) return make({
      nudge: 'One of the numbers you entered is wrong. It is shown in red.',
      full: `The ${val[wrong]} at ${where(wrong)} is wrong. Erase it before you go on.`,
      area: [wrong], cells: [wrong], cell: wrong, val: 0, action: 'Erase it'
    });

    const s = S.legal(val), open = val.map((v, c) => c).filter(c => !val[c]);
    const clash = open.map(c => [c, marks[c] & ~s.cand[c]]).filter(x => x[1]);
    if (clash.length) {
      const cells = clash.map(x => x[0]);
      return make({
        nudge: 'Some of your pencil marks are already ruled out by a number in the same row, column or box.',
        full: 'The struck-out pencil marks can go, because that number is already in the same row, column or box.',
        area: [], cells, removed: clash, action: 'Remove them',
        marks: marks.map((m, c) => val[c] ? m : m & s.cand[c])
      });
    }

    // Only when every empty square is pencilled in do the marks tell us what
    // the player has ruled out. Until then a missing mark may mean nothing.
    const all = open.every(c => marks[c]);
    if (all) {
      const lost = open.find(c => !(marks[c] >> (solution[c] - 1) & 1));
      if (lost !== undefined) return make({
        nudge: `The pencil marks of one square in ${unitName(boxOf(lost))} leave out the right number.`,
        full: `The square at ${where(lost)} is missing the right number in its pencil marks. Put back every number that its row, column and box allow, and look at it again.`,
        area: boxOf(lost), cells: [lost], cell: lost, action: 'Put them back',
        marks: marks.map((m, c) => c === lost ? s.cand[c] : m)
      });
    }
    const plain = s.cand.slice();
    if (all) for (const c of open) s.cand[c] &= marks[c];

    const one = single(s);
    if (one) {
      const { cell, d, unit } = one, bit = 1 << (d - 1);
      const byMarks = unit ? unit.some(c => c !== cell && plain[c] & bit) : plain[cell] !== bit;
      const missing = marks[cell] && !(marks[cell] & bit) ? ` Your pencil marks there don't include ${d} yet.` : '';
      const row = S.units[Math.floor(cell / 9) * 3];
      return make({
        nudge: unit ? `Look at ${unitName(unit)}. One number has only one place left${byMarks ? ' in your pencil marks' : ''}.`
          : `Look at ${unitName(row)}. One square has only one number left${byMarks ? ' in your pencil marks' : ''}.`,
        full: (unit ? `In ${unitName(unit)}, ${d} only fits at ${where(cell)}${byMarks ? ', going by your pencil marks' : ''}.`
          : byMarks ? `Your pencil marks leave only ${d} at ${where(cell)}.`
            : `The square at ${where(cell)} can only be ${d}. Every other number is already in its row, column or box.`) + missing,
        area: unit || row, cells: unit || [], aim: [cell], cell, val: d, action: `Fill in ${d}`
      });
    }

    if (!all) return make({
      nudge: 'No square can be filled in directly. The next step needs pencil marks in every empty square.',
      full: 'I can pencil in every number that still fits, and keep the marks you already made. Then ask for another hint.',
      area: open.filter(c => !marks[c]), action: 'Pencil them in',
      marks: marks.map((m, c) => val[c] || m >> (solution[c] - 1) & 1 ? m : plain[c])
    });

    const w = S.eliminate(s);
    if (w) {
      const [nudge, full, area] = explain(w);
      return make({
        nudge, full, area, cells: w.cells, removed: w.removed, action: 'Remove these marks',
        marks: marks.map((m, c) => m & ~(w.removed.find(x => x[0] === c)?.[1] || 0))
      });
    }
    const c = open[0];
    return make({
      nudge: `This one is hard to reason out. I can give you the square at ${where(c)}.`,
      full: `The square at ${where(c)} is ${solution[c]}.`,
      area: [c], aim: [c], cell: c, val: solution[c], action: `Fill in ${solution[c]}`
    });
  }

  const api = { next };
  if (typeof module !== 'undefined') module.exports = api; else root.Hint = api;
})(this);
