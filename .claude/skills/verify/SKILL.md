---
name: verify
description: Check that the lotto site works, live or from this folder. Use after any change to the site, before opening a pull request, and for the weekly check.
---

# Verify the lotto site

- The live site: `node .claude/skills/verify/verify.cjs live`
- This folder, after a change: `node .claude/skills/verify/verify.cjs local`

It takes about two minutes and prints only failures. Add `--all` to see every check. It exits 0 when everything passes, 1 when something fails, and 2 when Playwright is missing (it prints how to install it).

It checks:

- The home page and the number lab at three screen sizes: content, errors, missing files, anything cut off or too wide.
- Every draw in all five games: six different numbers in range, no repeated date, in order. No draw missing in the last 60 days, and each jackpot matches the last draw. Christmas, New Year and Holy Thursday to Easter Sunday may have no draw.
- Using it on a phone: switch games, Random, save a typed line, refuse a number that is too high, reload, and run a draw.

## When something fails

1. Run it once more. A slow connection can fail one run.
2. Open the screenshots folder it names and look.
3. Fix the cause, not the check. Change a check only when the site was meant to change.
4. A missing draw: run `tools/update_draws.py` or wait for its next run. Never type in a result by hand or from one source.

When you add a feature, add a check for it in `verify.cjs`. `kit.cjs` is the same file in every Feynman Studio repo, so change them together. Visits made by the check are not counted.
