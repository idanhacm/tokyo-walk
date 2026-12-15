"""Find where a Taitō walk can approach a Sumida crossing today.

Reads only checked-in geometry (wards/taito/map.json and scene.js stops). No
download, no importer run. Usage from the repository root:

  python3 tests/taito-seam/seam.py           print the findings
  python3 tests/taito-seam/seam.py --write   rewrite wards/taito/seams/ (sumida.json, .svg, border.json)
  python3 tests/taito-seam/seam.py --check   fail if either file is out of date

The walkable model matches src/engine.js clear(): inside the ward border, not
on open water (outer ring minus holes) and clear of building footprints by the
player radius. Street furniture (lamps, trees, vending machines) and hand-built
landmark collision are not modelled; tests/taito-seam/walk.cjs checks the
result in the game.
"""
import argparse
import heapq
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SEAM = ROOT / "wards/taito/seams/sumida.json"
PLAN = ROOT / "wards/taito/seams/sumida.svg"
BORDER = ROOT / "wards/taito/seams/border.json"
MAJOR = 3  # road kinds 3 and 4: 12.8 m and 19 m wide
# tools/geography.py: Taitō origin and zoom-16 Web Mercator tile units.
ORIGIN = (139.796641, 35.71067)
TILES = 65536
EARTH = 40075016.6856
PLAYER_RADIUS = 0.21  # src/engine.js clear()
STOP_NAME = "Sumida River"  # stop 6 in wards/taito/scene.js
ROAD_WIDTHS = [2.45, 4.55, 7.65, 12.8, 19]  # src/city.js, by road kind
ON_BORDER = 0.5  # metres: an endpoint this close to the border was clipped there
SEARCH = 700  # metres from the stop to look for crossings
VIEW_BACK = 10  # metres inland of the last reachable point for the viewpoint


def tile(lon, lat):
    return ((lon + 180) / 360 * TILES,
            (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * TILES / 2)


ORIGIN_TILE = tile(*ORIGIN)
SCALE = EARTH * math.cos(math.radians(ORIGIN[1])) / TILES  # local metres per tile unit


def to_local(lon, lat):
    tx, ty = tile(lon, lat)
    return ((tx - ORIGIN_TILE[0]) * SCALE, (ty - ORIGIN_TILE[1]) * SCALE)


def to_geo(x, z):
    tx = x / SCALE + ORIGIN_TILE[0]
    ty = z / SCALE + ORIGIN_TILE[1]
    lon = tx / TILES * 360 - 180
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * ty / TILES))))
    return lon, lat


def inside(x, z, path):
    hit, j = False, len(path) - 2
    for i in range(0, len(path), 2):
        a, b = path[i + 1], path[j + 1]
        if (a > z) != (b > z) and x < (path[j] - path[i]) * (z - a) / (b - a) + path[i]:
            hit = not hit
        j = i
    return hit


def box(path):
    xs, zs = path[0::2], path[1::2]
    return min(xs), min(zs), max(xs), max(zs)


def ring_distance(x, z, path):
    best, at = math.inf, None
    for i in range(0, len(path), 2):
        x0, z0 = path[i], path[i + 1]
        x1, z1 = path[(i + 2) % len(path)], path[(i + 3) % len(path)]
        dx, dz = x1 - x0, z1 - z0
        t = max(0.0, min(1.0, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz or 1)))
        d = math.hypot(x - x0 - t * dx, z - z0 - t * dz)
        if d < best:
            best, at = d, (x0 + t * dx, z0 + t * dz)
    return best, at


def stop(name=STOP_NAME):
    """Index (from 1), east and south of a stop whose position is written as numbers."""
    text = (ROOT / "wards/taito/scene.js").read_text(encoding="utf-8")
    names = re.findall(r"^\s*\['([^']+)', '[^']+',", text, re.M)
    m = re.search(r"\['%s', '[^']+', (-?[\d.]+), (-?[\d.]+)," % re.escape(name), text)
    if not m:
        raise SystemExit(f"No numeric stop named {name} in wards/taito/scene.js")
    return names.index(name) + 1, float(m[1]), float(m[2])


class Ward:
    def __init__(self, data):
        self.border = data["border"]
        self.water = data["water"]
        self.roads = data["roads"]
        self.buildings = [b[1:] for b in data["buildings"]]
        # Bounding boxes and a 16 m bucket grid keep point tests fast.
        self._water = [(box(outer), outer, holes) for outer, *holes in self.water]
        self._cells = {}
        for p in self.buildings:
            x0, z0, x1, z1 = box(p)
            for cx in range(int(x0 // 16), int(x1 // 16) + 1):
                for cz in range(int(z0 // 16), int(z1 // 16) + 1):
                    self._cells.setdefault((cx, cz), []).append(p)

    def footprint(self, x, z):
        return any(inside(x, z, p) for p in self._cells.get((int(x // 16), int(z // 16)), ()))

    def on_water(self, x, z):
        return any(b[0] <= x <= b[2] and b[1] <= z <= b[3] and inside(x, z, outer)
                   and not any(inside(x, z, h) for h in holes)
                   for b, outer, holes in self._water)

    def blocked_by(self, x, z):
        """Why the player cannot stand here, or None."""
        if not inside(x, z, self.border):
            return "outside the ward border"
        r = PLAYER_RADIUS
        if any(self.footprint(px, pz) for px, pz in ((x, z), (x - r, z), (x + r, z), (x, z - r), (x, z + r))):
            return "building footprint"
        if self.on_water(x, z):
            return "open water"
        return None

    def candidates(self, x, z):
        """Road ends clipped at the border within SEARCH metres, widest first."""
        found = []
        for kind, *p in self.roads:
            for end, prev in ((0, 2), (len(p) - 2, len(p) - 4)):
                ex, ez = p[end], p[end + 1]
                if math.hypot(ex - x, ez - z) > SEARCH:
                    continue
                gap, _ = ring_distance(ex, ez, self.border)
                if gap <= ON_BORDER:
                    # Ordered from the inland end to the border end.
                    line = p if end else [v for i in range(len(p) - 2, -1, -2) for v in p[i:i + 2]]
                    found.append({"kind": kind, "width": ROAD_WIDTHS[kind], "line": line, "gap": gap,
                                  "distance": math.hypot(ex - x, ez - z)})
        found.sort(key=lambda c: (-c["kind"], c["distance"]))
        return found

    def march(self, line, step=0.25):
        """Walk the road centreline toward the border; return the last standable
        point, metres covered, and what stopped the walk."""
        last, covered, why = None, 0.0, None
        for i in range(0, len(line) - 2, 2):
            x0, z0, x1, z1 = line[i:i + 4]
            length = math.hypot(x1 - x0, z1 - z0)
            n = max(1, math.ceil(length / step))
            for k in range(n + 1):
                x, z = x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n
                why = self.blocked_by(x, z)
                if why:
                    return last, covered, why
                if last:
                    covered += math.hypot(x - last[0], z - last[1])
                last = (x, z)
        return last, covered, None

    def path(self, start, goal, cell=0.5, margin=1.0):
        """Shortest 8-way grid path between two standable points, keeping
        `margin` metres from footprints where possible."""
        sx, sz = start
        lo_x, hi_x = min(sx, goal[0]) - 60, max(sx, goal[0]) + 60
        lo_z, hi_z = min(sz, goal[1]) - 60, max(sz, goal[1]) + 60
        cols, rows = int((hi_x - lo_x) / cell) + 1, int((hi_z - lo_z) / cell) + 1
        pt = lambda c, r: (lo_x + c * cell, lo_z + r * cell)
        cache = {}

        def ok(c, r):
            if (c, r) not in cache:
                x, z = pt(c, r)
                cache[(c, r)] = not self.blocked_by(x, z) and all(
                    not self.blocked_by(x + dx, z + dz) for dx, dz in
                    ((margin, 0), (-margin, 0), (0, margin), (0, -margin)))
            return cache[(c, r)]

        a = (round((sx - lo_x) / cell), round((sz - lo_z) / cell))
        b = (round((goal[0] - lo_x) / cell), round((goal[1] - lo_z) / cell))
        frontier, came, cost = [(0, a)], {a: None}, {a: 0}
        while frontier:
            _, cur = heapq.heappop(frontier)
            if cur == b:
                break
            for dc in (-1, 0, 1):
                for dr in (-1, 0, 1):
                    nxt = (cur[0] + dc, cur[1] + dr)
                    if (dc or dr) and 0 <= nxt[0] < cols and 0 <= nxt[1] < rows and (nxt == b or ok(*nxt)):
                        g = cost[cur] + math.hypot(dc, dr)
                        if g < cost.get(nxt, math.inf):
                            cost[nxt], came[nxt] = g, cur
                            heapq.heappush(frontier, (g + math.dist(nxt, b), nxt))
        if b not in came:
            return None
        cells = []
        while b:
            cells.append(pt(*b))
            b = came[b]
        cells.reverse()
        return self.simplify(cells)

    def simplify(self, points):
        """Keep turning points whose straight legs stay standable."""
        out, i = [points[0]], 0
        while i < len(points) - 1:
            j = len(points) - 1
            while j > i + 1 and not self.clear_line(points[i], points[j]):
                j -= 1
            out.append(points[j])
            i = j
        return out

    def clear_line(self, a, b, step=0.25, margin=0.6):
        n = max(1, math.ceil(math.dist(a, b) / step))
        for k in range(n + 1):
            x, z = a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n
            if self.blocked_by(x, z) or any(self.blocked_by(x + dx, z + dz) for dx, dz in
                                            ((margin, 0), (-margin, 0), (0, margin), (0, -margin))):
                return False
        return True


def heading(a, b):
    """Game yaw in degrees: clockwise from north, x east and z south."""
    return math.degrees(math.atan2(b[0] - a[0], -(b[1] - a[1]))) % 360


def survey():
    data = json.loads((ROOT / "wards/taito/map.json").read_text(encoding="utf-8"))
    ward = Ward(data)
    index, sx, sz = stop()
    found = ward.candidates(sx, sz)
    if not found:
        raise SystemExit("No road reaches the border near the Sumida River stop")
    pick = found[0]
    line = pick["line"]
    end = (line[-2], line[-1])
    last, covered, why = ward.march(line)
    if why is None:
        raise SystemExit("The approach reaches the border: the crossing may already be walkable")
    # A viewpoint VIEW_BACK metres back along the approach, facing the crossing.
    lx, lz = last
    ux, uz = end[0] - lx, end[1] - lz
    norm = math.hypot(ux, uz)
    view = (lx - ux / norm * VIEW_BACK, lz - uz / norm * VIEW_BACK)
    if ward.blocked_by(*view):
        raise SystemExit("The viewpoint is not standable; adjust VIEW_BACK")
    route = ward.path((sx, sz), view)
    along = 0.0
    for i in range(0, len(line) - 2, 2):
        along += math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1])
    gap_border, _ = ring_distance(lx, lz, ward.border)

    def point(p, extra=None):
        lon, lat = to_geo(*p)
        out = {"east_m": round(p[0], 2), "south_m": round(p[1], 2), "lon": round(lon, 7), "lat": round(lat, 7)}
        out.update(extra or {})
        return out

    return {
        "about": "Where a Taitō walk can approach a Sumida River crossing today. Generated by "
                 "tests/taito-seam/seam.py from checked-in geometry; the far side is unverified.",
        "ward": {"slug": "taito", "code": 13106},
        "projection": {
            "origin_lon": ORIGIN[0], "origin_lat": ORIGIN[1],
            "method": "zoom-16 Web Mercator tile units scaled by a uniform local factor (tools/geography.py)",
            "metres_per_tile_unit": round(SCALE, 6),
            "axes": "east_m grows east, south_m grows south",
            "note": "One uniform scale is used, so local metres drift from ground metres by about 0.001% per 100 m north or south of the origin.",
        },
        "source": {
            "geometry": "GSI Vector Tile Experiment, experimental_bvmap zoom 16, clipped and simplified 2026-12-14 "
                        "to the 2020 administrative outline of 13106 (wards/taito/README.md)",
            "terms": "NOTICE.md: GSI terms and source attribution guidance apply to reuse of the geometry.",
            "names": "The map stores no names; the crossing is identified by geometry only.",
        },
        "stop": point((sx, sz), {"index": index, "name": STOP_NAME}),
        "crossing_candidate": {
            "road_kind": pick["kind"], "road_width_m": pick["width"],
            "status": "clipped line",
            "why": "The road continues over the river polygon to the ward border, but open water is not "
                   "walkable in the game and the map has no bridge deck, so this is not a verified connection.",
            "inland_end": point((line[0], line[1])),
            "boundary_point": point(end, {"gap_to_border_m": round(pick["gap"], 3)}),
            "centreline_length_m": round(along, 1),
            "other_candidates": [
                point((c["line"][-2], c["line"][-1]), {"road_kind": c["kind"], "from_stop_m": round(c["distance"])})
                for c in found[1:]
            ],
        },
        "last_reachable": point(last, {
            "along_road_m": round(covered, 1),
            "stopped_by": why,
            "gap_to_boundary_point_m": round(math.dist(last, end), 1),
            "gap_to_border_m": round(gap_border, 1),
        }),
        "viewpoint": point(view, {"heading_deg": round(heading(view, end), 1),
                                  "metres_inland_of_last_reachable": VIEW_BACK}),
        "walk_from_stop": [point(p) for p in route] if route else None,
        "uncertainty": [
            "Deck height: the map has no elevation for the crossing; the game would draw it at street level.",
            "Water: the river polygon covers the crossing, so clear() rejects every step past the bank.",
            "Collision: street furniture and landmark collision are not in map.json; walk.cjs checks the "
            "last reachable point in the game.",
            "Far side: outside Taitō and unverified. Sumida (#7) is not built.",
        ],
    }


def border_survey():
    """Every major road that meets the ward border, clockwise from north, with
    whether a walker can follow it to the border today."""
    data = json.loads((ROOT / "wards/taito/map.json").read_text(encoding="utf-8"))
    ward = Ward(data)
    xs, zs = ward.border[0::2], ward.border[1::2]
    cx, cz = sum(xs) / len(xs), sum(zs) / len(zs)
    sectors = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]
    found = []
    for kind, *p in ward.roads:
        if kind < MAJOR:
            continue
        for end in (0, len(p) - 2):
            ex, ez = p[end], p[end + 1]
            gap, _ = ring_distance(ex, ez, ward.border)
            if gap > ON_BORDER:
                continue
            line = p if end else [v for i in range(len(p) - 2, -1, -2) for v in p[i:i + 2]]
            last, covered, why = ward.march(line)
            if last is None:
                status, short = "segment lies on open water", None
            elif why in (None, "outside the ward border") or math.dist(last, (ex, ez)) < 1:
                status, short = "walkable to the border", 0.0
            else:
                status, short = f"stops at {why}", round(math.dist(last, (ex, ez)), 1)
            bearing = heading((cx, cz), (ex, ez))
            lon, lat = to_geo(ex, ez)
            found.append({
                "direction": sectors[round(bearing / 45) % 8],
                "bearing_from_centre_deg": round(bearing, 1),
                "road_kind": kind, "road_width_m": ROAD_WIDTHS[kind],
                "east_m": round(ex, 1), "south_m": round(ez, 1), "lon": round(lon, 7), "lat": round(lat, 7),
                "status": status, "short_of_border_m": short,
            })
    found.sort(key=lambda r: r["bearing_from_centre_deg"])
    counts = {}
    for r in found:
        counts[r["status"]] = counts.get(r["status"], 0) + 1
    return {
        "about": "Major roads (12.8 m and 19 m) that meet the Taitō border, clockwise from north of the ward centre. "
                 "Generated by tests/taito-seam/seam.py from checked-in geometry. Each status covers only the clipped "
                 "segment that touches the border, using the same walkability model as the game (border, water, "
                 "building footprints). Neighbouring wards are not named: the far side of every point is unverified.",
        "ward_centre": {"east_m": round(cx, 1), "south_m": round(cz, 1)},
        "detailed_records": {"Sumida River crossing": "sumida.json"},
        "summary": dict(sorted(counts.items())),
        "roads": found,
    }


def svg(record):
    """An annotated plan of the approach, drawn from the same geometry."""
    data = json.loads((ROOT / "wards/taito/map.json").read_text(encoding="utf-8"))
    pts = [(record["stop"]["east_m"], record["stop"]["south_m"]),
           (record["crossing_candidate"]["boundary_point"]["east_m"], record["crossing_candidate"]["boundary_point"]["south_m"])]
    x0, z0 = min(p[0] for p in pts) - 70, min(p[1] for p in pts) - 50
    x1, z1 = max(p[0] for p in pts) + 70, max(p[1] for p in pts) + 50
    k = 4  # pixels per metre
    near = lambda path: any(x0 - 50 < path[i] < x1 + 50 and z0 - 50 < path[i + 1] < z1 + 50 for i in range(0, len(path), 2))
    poly = lambda path: " ".join(f"{(path[i] - x0) * k:.1f},{(path[i + 1] - z0) * k:.1f}" for i in range(0, len(path), 2))
    at = lambda p: ((p["east_m"] - x0) * k, (p["south_m"] - z0) * k)
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {(x1 - x0) * k:.0f} {(z1 - z0) * k:.0f}" '
           f'font-family="sans-serif" font-size="13">',
           f'<rect width="100%" height="100%" fill="#f3f0e8"/>']
    for outer, *holes in data["water"]:
        if near(outer):
            d = " ".join("M" + poly(r).replace(" ", " L") + "Z" for r in [outer, *holes])
            out.append(f'<path d="{d}" fill="#9cc3dd" fill-rule="evenodd"/>')
    for kind, *path in data["roads"]:
        if near(path):
            out.append(f'<polyline points="{poly(path)}" fill="none" stroke="#fff" stroke-width="{seam_width(kind) * k:.1f}" '
                       f'stroke-linecap="round" opacity=".9"/>')
    for _, *path in data["buildings"]:
        if near(path):
            out.append(f'<polygon points="{poly(path)}" fill="#c9c1b4"/>')
    out.append(f'<polygon points="{poly(data["border"])}" fill="none" stroke="#7a3d8c" stroke-width="3" stroke-dasharray="10 6"/>')
    c = record["crossing_candidate"]
    a, b = at(c["inland_end"]), at(c["boundary_point"])
    out.append(f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="#d1495b" '
               f'stroke-width="4" stroke-dasharray="8 6"/>')
    route = " ".join(f"{at(p)[0]:.1f},{at(p)[1]:.1f}" for p in record["walk_from_stop"])
    out.append(f'<polyline points="{route}" fill="none" stroke="#1d6f42" stroke-width="4"/>')
    for key, label, colour in (("stop", "Stop 6 Sumida River", "#1d6f42"), ("viewpoint", "Viewpoint", "#1d6f42"),
                               ("last_reachable", "Last reachable (open water beyond)", "#d1495b")):
        x, y = at(record[key])
        out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="7" fill="{colour}" stroke="#fff" stroke-width="2"/>'
                   f'<text x="{x + 11:.1f}" y="{y - 9:.1f}" fill="#222" stroke="#f3f0e8" stroke-width="3" '
                   f'paint-order="stroke">{label}</text>')
    out.append(f'<circle cx="{b[0]:.1f}" cy="{b[1]:.1f}" r="7" fill="#fff" stroke="#d1495b" stroke-width="3"/>'
               f'<text x="{b[0] + 11:.1f}" y="{b[1] + 18:.1f}" fill="#222" stroke="#f3f0e8" stroke-width="3" '
               f'paint-order="stroke">Boundary point (clipped road, unverified)</text>')
    w = (x1 - x0) * k
    out.append(f'<g transform="translate({w - 120},{(z1 - z0) * k - 30})"><line x1="0" y1="0" x2="{50 * k}" y2="0" '
               f'stroke="#222" stroke-width="3"/><text x="0" y="-6">50 m</text></g>')
    out.append('<text x="12" y="22" fill="#222">North is up. Purple: ward border. Green: walk from the stop. '
               'Red dashes: road line over water.</text>')
    out.append('<text x="12" y="40" fill="#555">Geometry: GSI Vector Tile Experiment, adapted (see NOTICE.md).</text>')
    out.append("</svg>")
    return "\n".join(out) + "\n"


def seam_width(kind):
    return ROAD_WIDTHS[kind]


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--write", action="store_true")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    text = json.dumps(survey(), ensure_ascii=False, indent=2) + "\n"
    plan = svg(json.loads(text))
    border = json.dumps(border_survey(), ensure_ascii=False, indent=2) + "\n"
    if args.write:
        for path, body in ((SEAM, text), (PLAN, plan), (BORDER, border)):
            path.write_text(body, encoding="utf-8")
        print(f"Wrote {SEAM.relative_to(ROOT)}, {PLAN.relative_to(ROOT)} and {BORDER.relative_to(ROOT)}")
    elif args.check:
        for path, want in ((SEAM, text), (PLAN, plan), (BORDER, border)):
            if not path.is_file() or path.read_text(encoding="utf-8") != want:
                raise SystemExit(f"{path.relative_to(ROOT)} is out of date: run seam.py --write")
        print("The seam records match the checked-in geometry")
    else:
        print(text, end="")
        print(border, end="")


if __name__ == "__main__":
    main()
