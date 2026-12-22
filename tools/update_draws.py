"""Adds new PCSO results for 6/42, 6/45, 6/49, 6/55 and 6/58 to the files in draws/.

A result is accepted when 2 sources agree and none disagree, or when at least 3 agree.
Runs on draw nights only look for that night's result. The morning run also rechecks the
newest stored draw of each game and retries anything still missing. Exits with an error on a split or if results stop arriving.
"""
import collections, datetime as D, html, pathlib, re, subprocess, sys

DRAWS = pathlib.Path(__file__).resolve().parent.parent / 'draws'
SIX = r'((?:\d{1,2}[ \-]+){5}\d{1,2})\b'
GAMES = {  # highest number, draw days (Monday is 0), then each site's name for the game
    '642': (42, {1, 3, 5}, 'lotto-642', 'lotto642', None),
    '645': (45, {0, 2, 4}, 'mega-lotto-645', 'megalotto645', '6-45-lotto'),
    '649': (49, {1, 3, 6}, 'super-lotto-649', 'superlotto649', '6-49-super-lotto'),
    '655': (55, {0, 2, 5}, 'grand-lotto-655', 'grandlotto655', '6-55-grand-lotto'),
    '658': (58, {1, 4, 6}, 'ultra-lotto-658', 'ultralotto658', '6-58-ultra-lotto'),
}
RETRY_DAYS = 14        # keep looking for a missing draw this long
STALE_DAYS = 12        # long enough for the Christmas and Holy Week breaks


def page(url):
    p = subprocess.run(['curl', '-sSL', '-m', '30', '--retry', '2', '-A', 'Mozilla/5.0 (lotto.feynmanstudio.com results check)', '-w', '\n%{http_code}', url],
                       capture_output=True, text=True, errors='replace')
    body, _, code = p.stdout.rpartition('\n')
    if code != '200':
        return code or 'no answer', ''
    body = re.sub(r'(?s)<(script|style).*?</\1>', ' ', body)
    return code, re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', body)))


def sources(game, d):
    _, _, pcsodraw, gma, lottopcso = GAMES[game]
    mon, day, g = d.strftime('%B'), rf'0?{d.day}', f'6-{game[1:]}'
    m, date, name = mon.lower(), rf'{mon} {day}, {d.year}', rf'6/{game[1:]} [\w ]{{3,14}}?'
    found = {  # name: (address, pattern that must contain the draw's own date)
        'pcsodraw': (f'https://www.pcsodraw.com/{pcsodraw}/results/{d:%d}-{d.strftime("%b").lower()}-{d.year}/',
                     rf'6/{game[1:]} RESULTS (?:FOR|ON) {day} {mon} {d.year} \(\w+\) Winning numbers: {SIX}'),
        'gma': (f'https://www.gmanetwork.com/news/lotto/results/{gma}-{m}-{d:%d}-{d.year}/',
                rf'{date}.{{0,300}}?Winning Numbers {SIX}'),
        'philnews': (f'https://philnews.ph/{d:%Y/%m/%d}/{g}-lotto-result-today-{d.strftime("%A").lower()}-{m}-{d.day}-{d.year}',
                     rf'{name}Winning Numbers? {date} ,? ?\(?\w+\)? {SIX}'),
    }
    if lottopcso:
        found['lottopcso'] = (f'https://www.lottopcso.com/{lottopcso}-results-for-{m}-{d.day}-{d.year}/', rf'{name}{date} Winning Combination {SIX}')
    return found


def look_up(game, d):
    """Returns (balls or None, 'ok' | 'waiting' | 'split')."""
    found = {}
    for name, (url, pattern) in sources(game, d).items():
        code, text = page(url)
        hit = re.search(pattern, text, re.I)
        balls = [int(x) for x in re.findall(r'\d+', hit[1])] if hit else []
        if len(set(balls)) == 6 and all(1 <= b <= GAMES[game][0] for b in balls):
            found[name] = balls
        print(f'  {name}: {balls if name in found else "nothing yet"} (HTTP {code})')
    votes = collections.Counter(tuple(sorted(b)) for b in found.values())
    if not votes:
        return None, 'waiting'
    best, n = votes.most_common(1)[0]
    if n >= 3 or (n == 2 and len(votes) == 1):
        orders = collections.Counter(tuple(b) for b in found.values() if tuple(sorted(b)) == best)
        return list(orders.most_common(1)[0][0]), 'ok'
    return None, 'split' if len(votes) > 1 else 'waiting'


def update(game, now, full):
    """Returns (lines saved, problems)."""
    csv = DRAWS / f'{game}.csv'
    lines = csv.read_text().split()
    draws = {D.date.fromisoformat(l[:10]): [int(x) for x in l[11:].split(',')] for l in lines[1:]}
    newest, problems, changed = max(draws), [], []
    recent = {tuple(sorted(draws[d])) for d in sorted(draws)[-30:]}
    start = min(newest, now.date() - D.timedelta(RETRY_DAYS))
    for d in (start + D.timedelta(i) for i in range((now.date() - start).days + 1)):
        if d.weekday() not in GAMES[game][1] or (d == now.date() and now.hour < 21) or (d in draws and (d != newest or not full)):
            continue
        if not full and (now.date() - d).days > 1:
            continue
        print(f'6/{game[1:]}', d, 'recheck' if d in draws else 'new')
        balls, state = look_up(game, d)
        if state == 'split' and (now.date() - d).days <= 2:  # email for two days, keep retrying after
            problems.append(f'6/{game[1:]} {d}: the sources disagree')
        if not balls or (d in draws and sorted(balls) == sorted(draws[d])):
            continue
        if tuple(sorted(balls)) in recent:  # a site copied an older result onto a new date
            problems.append(f'6/{game[1:]} {d}: same six numbers as a recent draw, needs a look')
            continue
        draws[d] = balls
        changed.append(f'6/{game[1:]} {d}: ' + ' '.join(f'{b:02d}' for b in balls))
    if changed:
        csv.write_text(lines[0] + '\n' + ''.join(f'{d},' + ','.join(f'{b:02d}' for b in draws[d]) + '\n' for d in sorted(draws)))
    if (now.date() - max(draws)).days > STALE_DAYS:
        problems.append(f'6/{game[1:]}: no new result since {max(draws)}')
    return changed, problems


def main():
    now = D.datetime.now(D.timezone(D.timedelta(hours=8)))  # Manila
    full = 6 <= now.hour < 20 or '--full' in sys.argv
    changed, problems = [], []
    for game in GAMES:
        try:
            a, b = update(game, now, full)
        except Exception as e:  # one game's trouble must not stop the others
            a, b = [], [f'6/{game[1:]}: {e!r}']
        changed += a
        problems += b
    print('Saved:', changed or 'nothing new', '\nProblems:', problems or 'none')
    if len(sys.argv) > 2:
        pathlib.Path(sys.argv[1]).write_text('; '.join(changed))
        pathlib.Path(sys.argv[2]).write_text('\n'.join(problems))


if __name__ == '__main__':
    main()
