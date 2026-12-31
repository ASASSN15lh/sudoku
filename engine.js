// Sudoku engine: makes puzzles with exactly one solution and grades them by
// the hardest solving technique they need. No page code in here.
(function (root) {
  const ALL = 511;
  const units = [], unitsOf = [], peers = [];
  for (let i = 0; i < 9; i++) {
    const row = [], col = [], box = [];
    for (let j = 0; j < 9; j++) {
      row.push(i * 9 + j);
      col.push(j * 9 + i);
      box.push((Math.floor(i / 3) * 3 + Math.floor(j / 3)) * 9 + (i % 3) * 3 + (j % 3));
    }
    units.push(row, col, box);
  }
  for (let c = 0; c < 81; c++) {
    unitsOf[c] = units.filter(u => u.includes(c));
    peers[c] = [...new Set(unitsOf[c].flat())].filter(p => p !== c);
  }
  const rowOf = c => Math.floor(c / 9), colOf = c => c % 9;
  const bits = [];
  for (let m = 0; m < 512; m++) bits[m] = m ? bits[m >> 1] + (m & 1) : 0;
  const digitOf = m => 32 - Math.clz32(m);

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Backtracking search. Returns how many solutions exist, up to limit;
  // out receives the last one found.
  function search(grid, limit, out, random) {
    const g = grid.slice(), row = Array(9).fill(0), col = Array(9).fill(0), box = Array(9).fill(0);
    const boxOf = c => Math.floor(c / 27) * 3 + Math.floor((c % 9) / 3);
    for (let c = 0; c < 81; c++) if (g[c]) {
      const b = 1 << (g[c] - 1);
      if ((row[rowOf(c)] | col[colOf(c)] | box[boxOf(c)]) & b) return 0;
      row[rowOf(c)] |= b; col[colOf(c)] |= b; box[boxOf(c)] |= b;
    }
    let found = 0;
    (function step() {
      let best = -1, mask = 0, least = 10;
      for (let c = 0; c < 81; c++) if (!g[c]) {
        const m = ALL & ~(row[rowOf(c)] | col[colOf(c)] | box[boxOf(c)]);
        if (bits[m] < least) { least = bits[m]; best = c; mask = m; if (least < 2) break; }
      }
      if (best < 0) { found++; if (out) out.splice(0, 81, ...g); return; }
      let ds = [];
      for (let d = 1; d <= 9; d++) if (mask >> (d - 1) & 1) ds.push(d);
      if (random) shuffle(ds);
      const r = rowOf(best), k = colOf(best), x = boxOf(best);
      for (const d of ds) {
        const b = 1 << (d - 1);
        g[best] = d; row[r] |= b; col[k] |= b; box[x] |= b;
        step();
        g[best] = 0; row[r] &= ~b; col[k] &= ~b; box[x] &= ~b;
        if (found >= limit) return;
      }
    })();
    return found;
  }

  function combos(list, n) {
    if (!n) return [[]];
    return list.flatMap((x, i) => combos(list.slice(i + 1), n - 1).map(r => [x, ...r]));
  }

  // --- Solving the way a person does. cand[c] is a bitmask, val[c] a digit.
  // Each technique stops at its first find and notes it in s.why, for hints:
  // cells (where the pattern is), bits (its digits) and units (its lines or boxes).
  function place(s, c, d) {
    s.val[c] = d; s.cand[c] = 0; s.left--;
    for (const p of peers[c]) s.cand[p] &= ~(1 << (d - 1));
  }
  function drop(s, c, mask) {
    if (!(s.cand[c] & mask)) return false;
    s.cand[c] &= ~mask;
    return true;
  }
  function singles(s) {
    for (let c = 0; c < 81; c++)
      if (!s.val[c] && bits[s.cand[c]] === 1) { place(s, c, digitOf(s.cand[c])); return true; }
    for (const u of units) for (let d = 1; d <= 9; d++) {
      const at = u.filter(c => s.cand[c] >> (d - 1) & 1);
      if (at.length === 1) { place(s, at[0], d); return true; }
    }
    return false;
  }
  function locked(s) {
    for (const u of units) for (let b = 1; b < 512; b <<= 1) {
      const at = u.filter(c => s.cand[c] & b);
      if (at.length < 2 || at.length > 3) continue;
      for (const v of unitsOf[at[0]]) if (v !== u && at.every(c => v.includes(c))) {
        let hit = false;
        for (const c of v) if (!at.includes(c)) hit = drop(s, c, b) || hit;
        if (hit) { s.why = { name: 'locked', cells: at, bits: b, units: [u, v] }; return true; }
      }
    }
    return false;
  }
  function subsets(s, n) {
    for (const u of units) {
      const open = u.filter(c => !s.val[c]);
      if (open.length <= n) continue;
      for (const set of combos(open.filter(c => bits[s.cand[c]] <= n), n)) {
        const m = set.reduce((a, c) => a | s.cand[c], 0);
        if (bits[m] !== n) continue;
        let hit = false;
        for (const c of open) if (!set.includes(c)) hit = drop(s, c, m) || hit;
        if (hit) { s.why = { name: 'naked', cells: set, bits: m, units: [u] }; return true; }
      }
      const ds = [];
      for (let b = 1; b < 512; b <<= 1) {
        const k = open.filter(c => s.cand[c] & b).length;
        if (k && k <= n) ds.push(b);
      }
      for (const set of combos(ds, n)) {
        const m = set.reduce((a, b) => a | b, 0), at = open.filter(c => s.cand[c] & m);
        if (at.length !== n) continue;
        let hit = false;
        for (const c of at) hit = drop(s, c, ALL & ~m) || hit;
        if (hit) { s.why = { name: 'hidden', cells: at, bits: m, units: [u] }; return true; }
      }
    }
    return false;
  }
  function fish(s, n) { // X-wing (2) and swordfish (3)
    for (let b = 1; b < 512; b <<= 1) for (const byRow of [true, false]) {
      const cell = (l, k) => byRow ? l * 9 + k : k * 9 + l;
      const lines = [];
      for (let l = 0; l < 9; l++) {
        let m = 0;
        for (let k = 0; k < 9; k++) if (s.cand[cell(l, k)] & b) m |= 1 << k;
        if (bits[m] >= 2 && bits[m] <= n) lines.push([l, m]);
      }
      for (const set of combos(lines, n)) {
        const m = set.reduce((a, x) => a | x[1], 0);
        if (bits[m] !== n) continue;
        let hit = false;
        for (let l = 0; l < 9; l++) if (!set.some(x => x[0] === l))
          for (let k = 0; k < 9; k++) if (m >> k & 1) hit = drop(s, cell(l, k), b) || hit;
        if (hit) {
          const across = [...Array(9).keys()].filter(k => m >> k & 1);
          s.why = {
            name: 'fish', bits: b, byRow, lines: set.map(x => x[0]), across,
            cells: set.flatMap(([l]) => across.map(k => cell(l, k))).filter(c => s.cand[c] & b)
          };
          return true;
        }
      }
    }
    return false;
  }
  function xyWing(s) {
    for (let p = 0; p < 81; p++) if (bits[s.cand[p]] === 2) {
      const wings = peers[p].filter(c => bits[s.cand[c]] === 2 && bits[s.cand[c] & s.cand[p]] === 1);
      for (const [a, b] of combos(wings, 2)) {
        const z = s.cand[a] & s.cand[b];
        if (bits[z] !== 1 || z & s.cand[p] || (s.cand[a] | s.cand[b]) !== (s.cand[p] | z)) continue;
        let hit = false;
        for (const c of peers[a]) if (c !== b && peers[b].includes(c)) hit = drop(s, c, z) || hit;
        if (hit) { s.why = { name: 'wing', cells: [p, a, b], bits: z }; return true; }
      }
    }
    return false;
  }
  // "What if": try a candidate, follow it with singles only, and rule it out
  // when it leads to a contradiction.
  function broken(s) {
    for (let c = 0; c < 81; c++) if (!s.val[c] && !s.cand[c]) return true;
    return units.some(u => {
      let m = 0;
      for (const c of u) m |= s.val[c] ? 1 << (s.val[c] - 1) : s.cand[c];
      return m !== ALL;
    });
  }
  function whatIf(s) {
    for (let c = 0; c < 81; c++) for (let d = 1; d <= 9; d++) if (s.cand[c] >> (d - 1) & 1) {
      const t = { val: s.val.slice(), cand: s.cand.slice(), left: s.left };
      place(t, c, d);
      while (!broken(t) && singles(t));
      if (broken(t)) { s.why = { name: 'whatif', cells: [c], bits: 1 << (d - 1) }; return drop(s, c, 1 << (d - 1)); }
    }
    return false;
  }

  const TIERS = [
    [singles],
    [locked, s => subsets(s, 2)],
    [s => subsets(s, 3), s => fish(s, 2), xyWing, s => fish(s, 3)],
    [whatIf]
  ];
  // 0 singles, 1 pairs and locked candidates, 2 triples, fish and wings,
  // 3 what-if chains, 4 beyond that.
  function grade(puzzle) {
    const s = { val: Array(81).fill(0), cand: Array(81).fill(ALL), left: 81 };
    puzzle.forEach((d, c) => { if (d) place(s, c, d); });
    let top = 0;
    solving: while (s.left) {
      for (let t = 0; t < TIERS.length; t++)
        if (TIERS[t].some(f => f(s))) { top = Math.max(top, t); continue solving; }
      return { tier: 4, val: s.val };
    }
    return { tier: top, val: s.val };
  }

  // Candidates for a grid, going by the numbers in it alone.
  function legal(val) {
    const s = { val: Array(81).fill(0), cand: Array(81).fill(ALL), left: 81 };
    val.forEach((d, c) => { if (d) place(s, c, d); });
    return s;
  }
  // The easiest step that rules out candidates: { ...why, removed: [[cell, bits]] }
  function eliminate(s) {
    const before = s.cand.slice();
    for (const tier of TIERS.slice(1)) for (const f of tier) if (f(s))
      return { ...s.why, removed: before.map((m, c) => [c, m & ~s.cand[c]]).filter(x => x[1]) };
    return null;
  }

  const LEVELS = {
    easy:    { name: 'Easy',    tier: 0, clues: [38, 42], about: 'Plenty of numbers to start from' },
    medium:  { name: 'Medium',  tier: 0, clues: [28, 31], about: 'Fewer numbers, simple logic' },
    hard:    { name: 'Hard',    tier: 1, clues: [0, 0],   about: 'Needs pencil marks and pairs' },
    expert:  { name: 'Expert',  tier: 2, clues: [0, 0],   about: 'Needs triples, X-wings and similar' },
    extreme: { name: 'Extreme', tier: 3, clues: [0, 0],   about: 'Needs long what-if chains' }
  };

  // One attempt. Returns null when the puzzle came out at another level.
  function attempt(id) {
    const { tier, clues: [lo, hi] } = LEVELS[id], solution = [];
    search(Array(81).fill(0), 1, solution, true);
    const puzzle = solution.slice(), stop = lo + Math.floor(Math.random() * (hi - lo + 1));
    let clues = 81;
    for (const c of shuffle([...Array(81).keys()])) {
      if (clues <= stop) break;
      puzzle[c] = 0;
      if (search(puzzle, 2) === 1) clues--; else puzzle[c] = solution[c];
    }
    if (hi && clues > hi) return null;
    return grade(puzzle).tier === tier ? { level: id, puzzle, solution } : null;
  }

  const api = { LEVELS, attempt, grade, search, peers, units, legal, eliminate };
  if (typeof module !== 'undefined') module.exports = api; else root.Sudoku = api;
})(this);
