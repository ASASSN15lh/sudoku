# Sudoku

A free sudoku without ads, for Android and PC, in one web page.

- Five levels, from Easy to Extreme. Every puzzle has exactly one solution.
- Pencil marks, undo, mistake counter, timer, dark and light mode.
- Can be installed from the browser and played offline.

There is nothing to build. `engine.js` makes and grades puzzles, `app.js` runs
the page, and `sw.js` keeps the game available offline. To try it on your
computer, run `python3 -m http.server` in this folder and open
http://localhost:8000.
