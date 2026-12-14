"""Match the 2024 PLATEAU Taito CityGML survey to the simplified game footprints.

Run in a fresh cache directory using Python with remotezip, shapely 2 and numpy.
Only height and floor counts are retained. Raw CityGML stays outside the game.
"""
import gzip
import json
import re
from pathlib import Path

import numpy as np
from shapely import Polygon, STRtree, intersection, area

URL = ("https://assets.cms.plateau.reearth.io/assets/27/"
       "f90235-aa3e-4b2e-937e-6c41499135d6/13106_taito-ku_city_2024_citygml_1_op.zip")
MAP = Path(__file__).resolve().parents[1] / "wards/taito/map.json"


def sources():
    cached = sorted(Path.cwd().glob("*_bldg_6697_op.gml.gz"))
    if len(cached) == 18 and all(f.stat().st_size for f in cached):
        return cached
    from remotezip import RemoteZip
    paths = []
    with RemoteZip(URL) as z:
        for item in z.infolist():
            if "/bldg/" not in item.filename or not item.filename.endswith(".gml"):
                continue
            path = Path(Path(item.filename).name + ".gz")
            paths.append(path)
            if not path.exists() or not path.stat().st_size:
                raw = z.read(item)
                with gzip.open(path, "wb", compresslevel=1) as cache:
                    cache.write(raw)
    return sorted(paths)


def survey(path):
    lat0 = np.radians(35.71067)
    scale = 40075016.6856 * np.cos(lat0) / (2 * np.pi)
    def mercator(lat):
        return np.arcsinh(np.tan(lat))

    with gzip.open(path) as source:
        for chunk in source.read().split(b"<bldg:Building ")[1:]:
            header = chunk.split(b"<bldg:lod1Solid>", 1)[0]
            match = re.search(rb"<bldg:measuredHeight[^>]*>([.\d]+)<", header)
            ring = re.search(rb"<gml:posList[^>]*>([^<]+)", header)
            if not match or not ring:
                continue
            height = float(match[1])
            if not 2 < height < 400:
                continue
            floors = re.search(rb"<bldg:storeysAboveGround>(\d+)<", header)
            lat, lon, _ = np.fromstring(ring[1], sep=" ").reshape(-1, 3).T
            x = np.radians(lon - 139.796641) * scale
            z = (mercator(lat0) - mercator(np.radians(lat))) * scale
            poly = Polygon(np.column_stack((x, z)))
            if poly.is_valid and poly.area > 1:
                yield poly, [round(height, 1), int(floors[1]) if floors and int(floors[1]) < 100 else 0]


def match():
    data = json.loads(MAP.read_text())
    source, values = zip(*(entry for path in sources() for entry in survey(path)))
    targets = [Polygon(np.array(p).reshape(-1, 2)).buffer(0) for _, *p in data['buildings']]
    left, right = STRtree(source).query(targets, predicate="intersects")
    covered = area(intersection(np.take(targets, left), np.take(source, right)))
    scores = covered / (area(np.take(targets, left)) + area(np.take(source, right)) - covered)
    measurements = [None] * len(targets)
    for i in np.argsort(scores):
        if scores[i] >= 0.50:
            measurements[left[i]] = values[right[i]]
    print(len(source), "survey buildings,", len(targets)-measurements.count(None), "matches")
    data['heights'] = measurements
    MAP.write_text(json.dumps(data, separators=(',', ':')))


if __name__ == "__main__":
    match()
