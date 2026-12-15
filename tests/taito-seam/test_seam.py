"""Run from the repository root:
  python3 -m unittest discover -s tests/taito-seam -p test_seam.py
"""
import json
import math
import unittest

import seam

RECORD = json.loads(seam.SEAM.read_text(encoding="utf-8"))
DATA = json.loads((seam.ROOT / "wards/taito/map.json").read_text(encoding="utf-8"))
WARD = seam.Ward(DATA)
xz = lambda p: (p["east_m"], p["south_m"])


def ground_metres(lon0, lat0, lon1, lat1):
    """Haversine distance, independent of the local projection."""
    r = 6371008.8
    p0, p1 = math.radians(lat0), math.radians(lat1)
    a = math.sin((p1 - p0) / 2) ** 2 + math.cos(p0) * math.cos(p1) * math.sin(math.radians(lon1 - lon0) / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


class Record(unittest.TestCase):
    def test_record_matches_checked_in_geometry(self):
        self.assertEqual(RECORD, seam.survey(), "run tests/taito-seam/seam.py --write")

    def test_far_side_stays_unverified(self):
        self.assertEqual(RECORD["crossing_candidate"]["status"], "clipped line")
        self.assertTrue(any("unverified" in u for u in RECORD["uncertainty"]))


class BorderSurvey(unittest.TestCase):
    SURVEY = json.loads(seam.BORDER.read_text(encoding="utf-8"))

    def test_survey_matches_checked_in_geometry(self):
        self.assertEqual(self.SURVEY, seam.border_survey(), "run tests/taito-seam/seam.py --write")

    def test_sumida_candidate_is_listed_consistently(self):
        b = RECORD["crossing_candidate"]["boundary_point"]
        rows = [r for r in self.SURVEY["roads"] if math.dist((r["east_m"], r["south_m"]), xz(b)) < 0.2]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["status"], "stops at open water")
        self.assertAlmostEqual(rows[0]["short_of_border_m"], RECORD["last_reachable"]["gap_to_boundary_point_m"], delta=0.2)

    def test_every_point_is_on_the_border_and_round_trips(self):
        for r in self.SURVEY["roads"]:
            with self.subTest(r["direction"], east=r["east_m"]):
                gap, _ = seam.ring_distance(r["east_m"], r["south_m"], WARD.border)
                self.assertLessEqual(gap, seam.ON_BORDER + 0.1)
                self.assertLess(math.dist(seam.to_local(r["lon"], r["lat"]), (r["east_m"], r["south_m"])), 0.5)

    def test_bearings_run_clockwise(self):
        bearings = [r["bearing_from_centre_deg"] for r in self.SURVEY["roads"]]
        self.assertEqual(bearings, sorted(bearings))
        self.assertEqual(sum(self.SURVEY["summary"].values()), len(self.SURVEY["roads"]))


class Projection(unittest.TestCase):
    POINTS = ("stop", "last_reachable", "viewpoint")

    def test_round_trip_within_half_a_metre(self):
        for name in self.POINTS + ("boundary_point",):
            p = RECORD[name] if name != "boundary_point" else RECORD["crossing_candidate"][name]
            with self.subTest(name):
                back = seam.to_local(*seam.to_geo(*xz(p)))
                self.assertLess(math.dist(back, xz(p)), 1e-6)
                # The stored, rounded coordinates also round-trip within 0.5 m.
                self.assertLess(math.dist(seam.to_local(p["lon"], p["lat"]), xz(p)), 0.5)

    def test_origin_is_zero(self):
        self.assertLess(math.dist(seam.to_local(*seam.ORIGIN), (0, 0)), 1e-6)

    def test_local_metres_match_ground_distance(self):
        a, b = RECORD["stop"], RECORD["crossing_candidate"]["boundary_point"]
        local = math.dist(xz(a), xz(b))
        ground = ground_metres(a["lon"], a["lat"], b["lon"], b["lat"])
        self.assertLess(abs(local - ground), 0.05 * local / 100 + 0.1)

    def test_axes_point_east_and_south(self):
        lon, lat = seam.to_geo(100, 0)
        self.assertGreater(lon, seam.ORIGIN[0])
        self.assertAlmostEqual(lat, seam.ORIGIN[1], places=6)
        lon, lat = seam.to_geo(0, 100)
        self.assertLess(lat, seam.ORIGIN[1])

    def test_reversed_axes_are_detected(self):
        p = RECORD["crossing_candidate"]["boundary_point"]
        swapped = seam.to_geo(p["south_m"], p["east_m"])
        self.assertGreater(ground_metres(p["lon"], p["lat"], *swapped), 100)
        # Swapping east and south lands the point outside the ward here.
        self.assertTrue(WARD.blocked_by(p["south_m"], p["east_m"]) or
                        math.dist(xz(p), (p["south_m"], p["east_m"])) > 100)


class Boundary(unittest.TestCase):
    def test_boundary_point_lies_on_the_border(self):
        gap, _ = seam.ring_distance(*xz(RECORD["crossing_candidate"]["boundary_point"]), WARD.border)
        self.assertLessEqual(gap, seam.ON_BORDER)
        self.assertEqual(round(gap, 3), RECORD["crossing_candidate"]["boundary_point"]["gap_to_border_m"])

    def test_displaced_endpoint_is_not_a_crossing(self):
        c = RECORD["crossing_candidate"]
        end, start = xz(c["boundary_point"]), xz(c["inland_end"])
        n = math.dist(end, start)
        moved = (end[0] - (end[0] - start[0]) / n * 5, end[1] - (end[1] - start[1]) / n * 5)
        gap, _ = seam.ring_distance(*moved, WARD.border)
        self.assertGreater(gap, seam.ON_BORDER)

    def test_out_of_ward_staging_point_is_rejected(self):
        c = RECORD["crossing_candidate"]
        end, start = xz(c["boundary_point"]), xz(c["inland_end"])
        n = math.dist(end, start)
        beyond = (end[0] + (end[0] - start[0]) / n * 30, end[1] + (end[1] - start[1]) / n * 30)
        self.assertEqual(WARD.blocked_by(*beyond), "outside the ward border")

    def test_last_reachable_point_and_the_step_beyond(self):
        last = RECORD["last_reachable"]
        self.assertIsNone(WARD.blocked_by(*xz(last)))
        c = RECORD["crossing_candidate"]
        end = xz(c["boundary_point"])
        n = math.dist(end, xz(last))
        step = (last["east_m"] + (end[0] - last["east_m"]) / n * 0.5,
                last["south_m"] + (end[1] - last["south_m"]) / n * 0.5)
        self.assertEqual(WARD.blocked_by(*step), last["stopped_by"])
        self.assertEqual(last["stopped_by"], "open water")

    def test_viewpoint_and_route_are_standable(self):
        self.assertIsNone(WARD.blocked_by(*xz(RECORD["viewpoint"])))
        route = [xz(p) for p in RECORD["walk_from_stop"]]
        self.assertLess(math.dist(route[0], xz(RECORD["stop"])), 1)
        self.assertLess(math.dist(route[-1], xz(RECORD["viewpoint"])), 1)
        for a, b in zip(route, route[1:]):
            self.assertTrue(WARD.clear_line(a, b, margin=0), f"leg {a} to {b}")

    def test_gaps_are_reported_apart_from_projection_error(self):
        last = RECORD["last_reachable"]
        self.assertGreater(last["gap_to_boundary_point_m"], 50)
        self.assertGreater(last["gap_to_border_m"], 50)


if __name__ == "__main__":
    unittest.main()
