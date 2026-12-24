#!/usr/bin/env python3
"""Generate the lightweight Nigeria SVG state paths from the MIT-licensed nigeria-data dataset.

Run from the repository root:
  python scripts/generate-nigeria-map.py /path/to/nigeria-states-and-geolocation.min.json
Without an input file the script downloads the public dataset archive to memory.
"""

import io
import json
import math
import sys
import tarfile
import urllib.request
from pathlib import Path

ARCHIVE = 'https://codeload.github.com/dev-inately/nigeria-data/tar.gz/refs/heads/main'
MEMBER = 'nigeria-data-main/data/nigeria-states-and-geolocation.min.json'
OUTPUT = Path(__file__).resolve().parents[1] / 'lib' / 'nigeriaMapPaths.json'
WIDTH, HEIGHT, PADDING = 680, 620, 30


def distance(point, start, end):
    x, y = point
    x1, y1 = start
    x2, y2 = end
    dx, dy = x2 - x1, y2 - y1
    if dx == 0 and dy == 0:
        return math.hypot(x - x1, y - y1)
    t = max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)))
    return math.hypot(x - (x1 + t * dx), y - (y1 + t * dy))


def simplify(points, tolerance):
    if len(points) < 3:
        return points
    start, end = points[0], points[-1]
    if start == end and len(points) > 3:
        # Split a closed ring so its farthest points are retained on both sides.
        middle = len(points) // 2
        return simplify(points[:middle + 1], tolerance)[:-1] + simplify(points[middle:], tolerance)
    farthest, index = 0, 0
    for i, point in enumerate(points[1:-1], 1):
        value = distance(point, start, end)
        if value > farthest:
            farthest, index = value, i
    if farthest > tolerance:
        return simplify(points[:index + 1], tolerance)[:-1] + simplify(points[index:], tolerance)
    return [start, end]


def rings(geometry):
    return geometry['coordinates'] if geometry['type'] == 'Polygon' else [ring for polygon in geometry['coordinates'] for ring in polygon]


def main():
    if len(sys.argv) > 1:
        data = json.loads(Path(sys.argv[1]).read_text())
    else:
        with urllib.request.urlopen(ARCHIVE, timeout=30) as response:
            archive = tarfile.open(fileobj=io.BytesIO(response.read()), mode='r:gz')
            data = json.load(archive.extractfile(MEMBER))

    points = [point for state in data for ring in rings(state['geometry']) for point in ring]
    min_lon, max_lon = min(point[0] for point in points), max(point[0] for point in points)
    min_lat, max_lat = min(point[1] for point in points), max(point[1] for point in points)
    scale = min((WIDTH - PADDING * 2) / (max_lon - min_lon), (HEIGHT - PADDING * 2) / (max_lat - min_lat))
    offset_x = (WIDTH - (max_lon - min_lon) * scale) / 2
    offset_y = (HEIGHT - (max_lat - min_lat) * scale) / 2

    def project(point):
        return (round(offset_x + (point[0] - min_lon) * scale, 1), round(offset_y + (max_lat - point[1]) * scale, 1))

    states = []
    for state in sorted(data, key=lambda item: item['state']):
        paths = []
        for ring in rings(state['geometry']):
            reduced = simplify(ring, 0.012 if state['state'] == 'Edo' else 0.025)
            if len(reduced) < 3:
                continue
            projected = [project(point) for point in reduced]
            paths.append('M' + 'L'.join(f'{x:g},{y:g}' for x, y in projected) + 'Z')
        states.append({'name': state['state'], 'code': state['state_code'], 'path': ''.join(paths), 'center': project(state['centroid']['coordinates'])})

    output = {'viewBox': [0, 0, WIDTH, HEIGHT], 'states': states, 'beninCity': project([5.62, 6.34])}
    OUTPUT.write_text(json.dumps(output, separators=(',', ':')) + '\n')
    print(f'{len(states)} states written to {OUTPUT.relative_to(OUTPUT.parents[1])} ({OUTPUT.stat().st_size:,} bytes)')


if __name__ == '__main__':
    main()
