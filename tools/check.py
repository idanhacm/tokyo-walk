"""Check every present ward and its map, without network or output files."""
import json
from math import isfinite
from build import ROOT, build, read


def require(condition, summary):
    if not condition:
        raise ValueError(summary)


def path(coords, minimum):
    require(len(coords) >= 2 * minimum and len(coords) % 2 == 0,
            "Expected coordinate pairs")
    require(all(type(n) in (float, int) and isfinite(n) for n in coords),
            "Non-numeric coordinate or invalid number")


catalog = json.loads(read("wards/catalog.json"))
require(len(catalog) == 23 and {v["code"] for v in catalog.values()} == set(range(13101, 13124)),
        "The catalog must contain the 23 special wards")
folders = [p for p in (ROOT / "wards").iterdir() if p.is_dir()]
require(any(p.name == "taito" for p in folders), "Taitō baseline missing")
for p in folders:
    require(p.name in catalog, f"Unknown ward {p.name}")
    data = json.loads(read(p / "map.json"))
    path(data["border"], 3)
    for rank, *coords in data["roads"]:
        require(rank in range(5), "Unknown street width")
        path(coords, 2)
    for kind, *coords in data["buildings"]:
        require(kind in (0, 1), "Unknown footprint class")
        path(coords, 3)
    for line in data["rail"]:
        path(line, 2)
    for water in data["water"]:
        require(water, "Water needs an outer ring")
        for ring in water:
            path(ring, 3)
    html = build(p.name)
    require("@@WARD@@" not in html and "@@JP@@" not in html, "Unexpanded template")
    require(html.count("</script>") == 2 and '<script src=' not in html, "Check embedded scripts")
    require(html == build(p.name), "Non-repeatable offline build")
    print(p.name, len(data["buildings"]), "footprints,", len(data["roads"]), "road features, OK")
