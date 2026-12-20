"""Bundle municipality population (Statistik Austria, CC BY 4.0) as src/main/assets/profiles.js.

Usage: python3 scripts/geo/profiles.py BEVSTAND_A.csv [BEVSTAND_B.csv ...]

Inputs are the semicolon separated OGD tables "Bevölkerung zu Jahresbeginn ab 2002
nach Gemeinden" (dataset family OGD_bevstandjbab2002_BevStand_<Jahr>) from
https://data.statistik.gv.at/. Pass the latest year and, for the trend, one roughly ten
years older. Every column whose name starts with F- is counted; rows are summed per
municipality code (C-GRGEMAKT-0) and year (C-A10-0, otherwise the year in the file name).
Vienna's district codes 9xxxx are summed into 90001 because the app treats Vienna as
one municipality. Output: const townProfiles={year:[newest,older],pop:{gkz:[newest,older]},wien:{bkz:[newest,older]}}.
"""
import csv, json, re, sys
from collections import defaultdict
from pathlib import Path

out = Path(__file__).resolve().parents[2] / 'src/main/assets/profiles.js'
counts = defaultdict(lambda: defaultdict(int))
for name in sys.argv[1:]:
    text = Path(name).read_bytes().decode('utf-8-sig', errors='replace')
    rows = csv.DictReader(text.splitlines(), delimiter=';')
    town = next(c for c in rows.fieldnames if 'GRGEMAKT' in c or 'GEMAKT' in c)
    year_col = next((c for c in rows.fieldnames if c.startswith('C-A10')), None)
    values = [c for c in rows.fieldnames if c.startswith('F-')]
    file_year = re.search(r'(20\d\d)', Path(name).name)
    for r in rows:
        code = re.search(r'(\d{5})$', r[town].strip())
        if not code:
            continue
        gkz = code.group(1)
        if gkz.startswith('9'):
            counts[int(re.search(r'(\d{4})', r[year_col]).group(1) if year_col else file_year.group(1))]['W' + gkz[:3]] += sum(int(float(r[v] or 0)) for v in values)
            gkz = '90001'
        y = re.search(r'(\d{4})', r[year_col]).group(1) if year_col else file_year.group(1)
        counts[int(y)][gkz] += sum(int(float(r[v] or 0)) for v in values)

years = sorted(counts)
assert years, 'Keine Daten gelesen'
newest = years[-1]
older = min(years, key=lambda y: abs(newest - 10 - y)) if len(years) > 1 else None
pop = {g: [n, counts[older].get(g) if older else None] for g, n in counts[newest].items() if not g.startswith('W')}
# Vienna's districts (Gemeindebezirke 901..923) separately, for the district figures.
wien = {g[1:]: [n, counts[older].get(g) if older else None] for g, n in counts[newest].items() if g.startswith('W')}
data = {'year': [newest, older], 'pop': pop, 'wien': wien}
out.write_text('const townProfiles=' + json.dumps(data, separators=(',', ':')) + ';\n')
print(newest, older, len(pop), sum(v[0] for v in pop.values()))
