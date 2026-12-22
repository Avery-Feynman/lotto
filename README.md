# 6/58 draw machine simulator

A 3D physics simulator of an air-mix lottery machine, live at https://lotto.feynmanstudio.com. Each simulated draw is compared with real PCSO Ultra Lotto 6/58 results.

Unofficial and not connected to PCSO. It can't predict a real draw.

- `index.html`: the page and its styles
- `app.js`: controls, comparisons and the match replay
- `scene.js`: the 3D machine (uses three.js, in `three.module.min.js`)
- `engine.js`: the physics
- `draws.csv`: every real draw since 2015, balls in draw order
- `tools/update_draws.py`: adds new results. GitHub runs it after each draw (`.github/workflows/draws.yml`)
- `hit.json`: recording of the simulated draw that matched August 11, 2024

## New results

The script reads four result sites. It adds a draw only when two agree and none disagree, or when at least three agree. If they split, nothing is added and the run fails, so GitHub emails the owner.

Any push to `main` updates the live site. To run it on your computer: `python3 -m http.server`, then open http://localhost:8000.
