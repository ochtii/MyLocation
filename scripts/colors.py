"""Generate a stable palette index for each district, including its exclaves."""
import json
from pathlib import Path
from collections import defaultdict
from itertools import combinations

assets = Path(__file__).resolve().parents[1] / 'src/main/assets'
areas = json.loads((assets/'at.js').read_text().split('=',1)[1].rstrip(';\n'))
vertices = defaultdict(set)
for name, _, rings in areas:
    for ring in rings:
        for point in ring:
            vertices[tuple(point)].add(name)
neighbors = {name:set() for name, _, _ in areas}
for group in vertices.values():
    for a,b in combinations(group,2):
        neighbors[a].add(b)
        neighbors[b].add(a)
colors = {}
while len(colors)<len(neighbors):
    def priority(name):
        return len({colors[n] for n in neighbors[name] if n in colors}), len(neighbors[name]), name
    name = max(neighbors.keys()-colors.keys(), key=priority)
    colors[name] = next(i for i in range(6) if all(colors.get(n)!=i for n in neighbors[name]))
assert all(colors[n]!=colors[m] for n in neighbors for m in neighbors[n])
assert len([n for n in colors if n.startswith('Wien ')])==23
print(len(colors),sum(map(len,neighbors.values()))//2,max(colors.values())+1)
(assets/'colors.js').write_text('const districtColors = '+json.dumps(colors,indent=2,sort_keys=True)+';\n')
