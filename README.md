# 6/58 draw machine simulator

A 3D physics simulator of an air-mix lottery machine, live at https://lotto.feynmanstudio.com. Each simulated draw is compared with real PCSO Ultra Lotto 6/58 results.

Unofficial and not connected to PCSO. It can't predict a real draw.

- `index.html`: the page and its styles
- `app.js`: controls, comparisons and the match replay
- `scene.js`: the 3D machine (uses three.js, in `three.module.min.js`)
- `engine.js`: the physics
- `history.js`: every real draw, packed
- `hit.json`: recording of the simulated draw that matched August 11, 2024

Any push to `main` updates the live site. To run it on your computer: `python3 -m http.server`, then open http://localhost:8000.
