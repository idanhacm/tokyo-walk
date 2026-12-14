"""Run with python3 -m unittest discover -s tools -p test_resident_budget.py."""
import unittest
from fractions import Fraction

from resident_budget import Assumptions, simulate


class ResidentBudgetTests(unittest.TestCase):
    def test_shared_lines(self):
        # One pair, 60 encounters. (400*1 + 400*0.25 + 40*4) / 1M USD per line.
        settings = Assumptions(turns=1)
        solo = simulate(2, 1, settings)
        group = simulate(2, 4, settings)
        self.assertEqual((group.calls, group.input_tokens, group.output_tokens, group.peak),
                         (60, 48000, 2400, 1))
        self.assertEqual(group.room_cost, Fraction("0.0396"))
        self.assertEqual(group.player_cost, Fraction("0.0099"))
        self.assertEqual((group.calls, group.room_cost), (solo.calls, solo.room_cost))

    def test_partial_burst_and_exact_budget(self):
        for budget in ("0.00132", "0.00197"):
            result = simulate(10, 1, Assumptions(budget=Fraction(budget)))
            self.assertEqual((result.calls, result.peak, result.room_cost),
                             (2, 2, Fraction("0.00132")))

    def test_idle_and_turn_caps(self):
        self.assertEqual(simulate(2, 1, Assumptions(max_turns=2)).calls, 120)
        self.assertEqual(simulate(2, 1, Assumptions(idle_seconds=3)).calls, 60)

    def test_no_traffic(self):
        for residents, players, budget in [(0, 1, 1), (1, 1, 1), (2, 0, 1), (2, 1, 0)]:
            result = simulate(residents, players, Assumptions(budget=budget))
            self.assertEqual((result.calls, result.peak, result.room_cost), (0, 0, 0))

    def test_invalid_inputs(self):
        for key in vars(Assumptions()):
            with self.subTest(key=key), self.assertRaises(ValueError):
                Assumptions(**{key: -1})
        for counts in [(-1, 1), (2, -1)]:
            with self.assertRaises(ValueError):
                simulate(*counts, Assumptions())
        with self.assertRaises(ValueError):
            Assumptions(cached=801)
        with self.assertRaises(ValueError):
            Assumptions(seconds_per_turn=0)
