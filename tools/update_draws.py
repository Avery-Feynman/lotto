"""Adds new PCSO Ultra Lotto 6/58 results to draws.csv.

A result is accepted when 2 sources agree and none disagree, or when at least 3 agree.
Also rechecks the newest stored draw. Exits with an error on a split or if results stop arriving.
"""
import collections, datetime as D, html, pathlib, re, subprocess, sys

CSV = pathlib.Path(__file__).resolve().parent.parent / 'draws.csv'
SIX = r'((?:\d{1,2}[ \-]+){5}\d{1,2})\b'
DRAW_DAYS = {1, 4, 6}  # Tuesday, Friday, Sunday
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


def sources(d):
    mon, day = d.strftime('%B'), rf'0?{d.day}'
    m = mon.lower()
    date = rf'{mon} {day}, {d.year}'
    return {  # name: (address, pattern that must contain the draw's own date)
        'pcsodraw': (f'https://www.pcsodraw.com/ultra-lotto-658/results/{d:%d}-{d.strftime("%b").lower()}-{d.year}/',
                     rf'RESULTS FOR {day} {mon} {d.year} \(\w+\) Winning numbers: {SIX}'),
        'gma': (f'https://www.gmanetwork.com/news/lotto/results/ultralotto658-{m}-{d:%d}-{d.year}/',
                rf'{date}.{{0,300}}?Winning Numbers {SIX}'),
        'lottopcso': (f'https://www.lottopcso.com/6-58-ultra-lotto-results-for-{m}-{d.day}-{d.year}/',
                      rf'6/58 Ultra Lotto {date} Winning Combination {SIX}'),
        'philnews': (f'https://philnews.ph/{d:%Y/%m/%d}/6-58-lotto-result-today-{d.strftime("%A").lower()}-{m}-{d.day}-{d.year}',
                     rf'6/58 Ultra Lotto Winning Numbers {date} ,? ?\(?\w+\)? {SIX}'),
    }


def look_up(d):
    """Returns (balls or None, 'ok' | 'waiting' | 'split')."""
    found = {}
    for name, (url, pattern) in sources(d).items():
        code, text = page(url)
        hit = re.search(pattern, text, re.I)
        balls = [int(x) for x in re.findall(r'\d+', hit[1])] if hit else []
        if len(set(balls)) == 6 and all(1 <= b <= 58 for b in balls):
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


def main():
    lines = CSV.read_text().split()
    draws = {D.date.fromisoformat(l[:10]): [int(x) for x in l[11:].split(',')] for l in lines[1:]}
    now = D.datetime.now(D.timezone(D.timedelta(hours=8)))  # Manila
    newest, problems, changed = max(draws), [], []
    past = {tuple(sorted(b)) for b in draws.values()}
    start = min(newest, now.date() - D.timedelta(RETRY_DAYS))
    days = [start + D.timedelta(i) for i in range((now.date() - start).days + 1)]
    for d in days:
        if d.weekday() not in DRAW_DAYS or (d == now.date() and now.hour < 21) or (d in draws and d != newest):
            continue
        print(d, 'recheck' if d in draws else 'new')
        balls, state = look_up(d)
        if state == 'split' and (now.date() - d).days <= 2:  # email for two days, keep retrying after
            problems.append(f'{d}: the sources disagree')
        if not balls or (d in draws and sorted(balls) == sorted(draws[d])):
            continue
        if d not in draws and tuple(sorted(balls)) in past:
            problems.append(f'{d}: same six numbers as an older draw, needs a look')
            continue
        draws[d] = balls
        changed.append(f'{d}: ' + ' '.join(f'{b:02d}' for b in balls))
    if changed:
        CSV.write_text(lines[0] + '\n' + ''.join(f'{d},' + ','.join(f'{b:02d}' for b in draws[d]) + '\n' for d in sorted(draws)))
        print('Saved', changed)
    if (now.date() - max(draws)).days > STALE_DAYS:
        problems.append(f'no new result since {max(draws)}')
    pathlib.Path(sys.argv[1]).write_text('; '.join(changed)) if len(sys.argv) > 1 else None
    pathlib.Path(sys.argv[2]).write_text('\n'.join(problems)) if len(sys.argv) > 2 else None
    print('Problems:', problems or 'none')


if __name__ == '__main__':
    main()
