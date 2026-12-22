# Lotto draw machine simulator

A 3D physics simulator of an air-mix lottery machine for PCSO 6/42, 6/45, 6/49, 6/55 and 6/58, live at https://lotto.feynmanstudio.com. It shows the latest results, compares simulated draws with every real one on file, and checks lines that visitors save in their own browser.

Unofficial and not connected to PCSO. It can't predict a real draw.

- `index.html`: the page and its styles
- `main.js`: the machine's controls, comparisons and the match replay
- `lines.js`: latest results and saved lines (kept in the visitor's browser only)
- `games.js`: the five games, their draw days, and loading results
- `scene.js`: the 3D machine (uses three.js, in `three.module.min.js`)
- `engine.js`: the physics
- `draws/`: every real draw on file, one file per game. From about mid-2008 the balls are in draw order
- `hit.json`: recording of the simulated 6/58 draw that matched August 11, 2024
- `tools/update_draws.py`: adds new results. GitHub runs it after each draw (`.github/workflows/draws.yml`)

## New results

The script reads up to four result sites per game. It adds a draw only when two agree and none disagree, or when at least three agree. If they split, nothing is added and the run fails, so GitHub emails the owner.

Any push to `main` updates the live site. To run it on your computer: `python3 -m http.server`, then open http://localhost:8000.
