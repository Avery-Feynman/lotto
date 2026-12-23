"""Adds new PCSO results for 6/42, 6/45, 6/49, 6/55 and 6/58 to the files in draws/.

A result is accepted when 2 sources agree and none disagree, or when at least 3 agree.
Runs on draw nights only look for that night's result. The morning run also rechecks the
newest stored draw of each game and retries anything still missing. Exits with an error on a split or if results stop arriving.

Jackpots go in draws/jackpots.json. Amounts need 2 sources that agree. So do winner counts, and one site that
always prints 0 winners is never asked. An uncertain count is stored as null, and the page then says nothing about it.
"""
import collections, datetime as D, functools, html, json, pathlib, re, subprocess, sys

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


@functools.lru_cache(None)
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


def jackpot(game, d, balls):
    """Returns {'d', 'p' (pesos), 'w' (winners or None)} for one draw, or None if no two sources agree on the amount."""
    src, nn = sources(game, d), game[1:]
    line = '-'.join(f'0?{b}' for b in balls)
    day = f'{d.strftime("%B").lower()}-{d.day}-{d.year}'
    ask = {  # name: (address, pattern: amount, then winners where the site can be trusted on them)
        'pcsodraw': ('https://www.pcsodraw.com/', rf'6/{nn}(?: JACKPOT)? \[(?P<w>\d+) win\] ₱ ?(?P<p>[\d,]+\.\d\d) : {d:%m/%d/%Y}'),
        'lottopinas': (f'https://www.lottopinas.com/{d:%Y/%m}/pcso-lotto-result-today-{day}.html',
                       rf'6/{nn} Winning Combinations?: ?{line} Jackpot Prize: (?:Php|₱) ?(?P<p>[\d,]+\.\d\d) Winners?: ?(?P<w>\d+)'),
        'gma': (src['gma'][0], r'Jackpot Prize P(?P<p>[\d,]+\.\d\d)'),
        'philnews': (src['philnews'][0], rf'{line} Jackpot Prize ₱(?P<p>[\d, ]+\.\d\d)'),
    }
    if 'lottopcso' in src:
        ask['lottopcso'] = (src['lottopcso'][0], rf'{line} Jackpot Prize ₱(?P<p>[\d,]+\.\d\d) Jackpot Winner \(6 out of 6\) (?P<w>\d+)')
    money, wins = {}, {}
    for name, (url, pattern) in ask.items():
        hit = re.search(pattern, page(url)[1], re.I)
        if hit:
            money[name] = float(re.sub(r'[ ,]', '', hit['p']))
            if 'w' in hit.groupdict():
                wins[name] = int(hit['w'])
    print('  jackpot', money, 'winners', wins)
    votes = collections.Counter(money.values()).most_common()
    if not votes or votes[0][1] < 2 or len(votes) > 1 and votes[1][1] == votes[0][1]:
        return None
    pesos = votes[0][0]
    agree = [w for name, w in wins.items() if money[name] == pesos]
    return {'d': str(d), 'p': pesos, 'w': agree[0] if len(agree) > 1 and len(set(agree)) == 1 else None}


def update_jackpots(now, full):
    """Refreshes the newest draw's jackpot for each game. Never fails the run: results matter more.

    On December 22, 2026 the sites printed 0 winners at first, then 1. So 0 winners only counts in the daytime
    recheck, and a winner is never turned back into 0."""
    file, changed = DRAWS / 'jackpots.json', []
    pots = json.loads(file.read_text()) if file.exists() else {}
    for game in GAMES:
        try:
            day, *balls = (DRAWS / f'{game}.csv').read_text().split()[-1].split(',')
            old = pots.get(game, {})
            if old.get('d') == day and not full and (old.get('w') is not None or now.hour < 21):
                continue
            print(f'6/{game[1:]}', day)
            new = jackpot(game, D.date.fromisoformat(day), [int(b) for b in balls])
            if new and new['w'] == 0 and (not full or old.get('d') == day and old.get('w')):
                new['w'] = None
            if new and new != old and not (old.get('d') == day and old.get('p') == new['p'] and new['w'] is None):
                pots[game] = new
                changed.append(f"6/{game[1:]} jackpot {new['p']:,.2f}, winners {'?' if new['w'] is None else new['w']}")
        except Exception as e:
            print('  jackpot skipped:', repr(e))
    if changed:
        file.write_text(json.dumps(pots, indent=1, sort_keys=True) + '\n')
    return changed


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
    try:  # GitHub's timer often runs late or not at all, so any daytime run finishes a winner count left open overnight
        unsure = any(j.get('w') is None for j in json.loads((DRAWS / 'jackpots.json').read_text()).values())
    except Exception:
        unsure = False
    full = now.hour in (7, 8, 11, 12) or 7 <= now.hour < 20 and unsure or '--full' in sys.argv
    changed, problems = [], []
    for game in GAMES:
        try:
            a, b = update(game, now, full)
        except Exception as e:  # one game's trouble must not stop the others
            a, b = [], [f'6/{game[1:]}: {e!r}']
        changed += a
        problems += b
    changed += update_jackpots(now, full)
    print('Saved:', changed or 'nothing new', '\nProblems:', problems or 'none')
    if len(sys.argv) > 2:
        pathlib.Path(sys.argv[1]).write_text('; '.join(changed))
        pathlib.Path(sys.argv[2]).write_text('\n'.join(problems))


if __name__ == '__main__':
    main()
