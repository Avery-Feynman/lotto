# Lotto draw machine simulator

A 3D physics simulator of an air-mix lottery machine for PCSO 6/42, 6/45, 6/49, 6/55 and 6/58, live at https://lotto.feynmanstudio.com. It shows the latest results, compares simulated draws with every real one on file, and checks lines that visitors save in their own browser.

Unofficial and not connected to PCSO. It can't predict a real draw.

- `index.html`: the page and its styles
- `main.js`: the machine's controls, comparisons and the match replay
- `results.js`: tonight's draws, latest results, past draws and number counts
- `lines.js`: saved lines (kept in the visitor's browser only)
- `lab.html`, `lab.js`: the number lab, eleven checks on the real draws
- `stats.js`: the lab's math. Each check compares real draws with pure luck and was tested on simulated fair lotteries
- `games.js`: the five games, their draw days, and loading results
- `scene.js`: the 3D machines (uses three.js, in `three.module.min.js`)
- `engine.js`: the physics, version 3 (two machines; bounce, grip, spin, and air that the balls slow down)
- `sound.js`: the blower, ball clicks and chimes, all made in the browser
- `share.js`: turns saved lines into a picture
- `check.js`: Check a ticket. Reads a photo of a PCSO ticket on the visitor's device, lets them fix the numbers, and shows what each line won
- `scan.js`: the ticket reader's own steps (clean the photo, level it, read it three ways and vote, find the lines and draw dates) and the prize rules
- `ocr/`: tesseract.js 5.1.1 with its English data, loaded only when someone checks a ticket (Apache 2.0). Nothing is sent anywhere
- `draws/`: every real draw on file, one file per game. From about mid-2008 the balls are in draw order
- `draws/jackpots.json`: the jackpot and number of winners in each game's last draw
- `draws/special.json`: jackpots PCSO sets ahead of time, such as the Christmas one, added by hand
- `sw.js`: lets the site open offline. It always tries the network first
- `hit.json`: recording of the simulated 6/58 draw that matched August 11, 2024
- `tools/update_draws.py`: adds new results. GitHub runs it after each draw (`.github/workflows/draws.yml`)

## New results

GitHub checks every 12 to 15 minutes from 9:11 to 10:59 PM Manila time, then a few times overnight and in the morning. A page that's already open looks for new results every few minutes after a draw. The script reads up to four result sites per game. It adds a draw only when two agree and none disagree, or when at least three agree. Jackpots are checked the same way. If they split, nothing is added and the run fails, so GitHub emails the owner.

## Cloudflare version (being tested)

The same files can also run on Cloudflare, which then finds new results itself instead of waiting for GitHub's timer. `worker/results.js` holds the result rules, the same as `tools/update_draws.py`, so change both together. `worker/index.js` serves the site and runs the checks, one game at a time, on the schedule in `wrangler.jsonc`. New results are kept in a Cloudflare KV store called `lotto-results` and added to the files from this repo when a page asks for them. `/status.json` shows the latest checks. The test address is https://lotto.jays-basingan.workers.dev. Cloudflare rebuilds it on every push to `main`, through its GitHub app (the app needs access to this repo). `_headers` sets the security headers and `.assetsignore` lists what isn't published.

When you change any `.js` file, raise the `?v=` number everywhere it appears (and `NAME` and `V` in `sw.js`) so browsers don't mix old and new files. Any push to `main` updates the live site. To run it on your computer: `python3 -m http.server`, then open http://localhost:8000.
