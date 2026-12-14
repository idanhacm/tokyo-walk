"""Estimate one hour of shared fictional resident dialogue offline.

Run python3 tools/resident_budget.py for the sample table. Residents form
pairs (an odd resident waits). Each minute a visitor stops at the stalls,
triggering one encounter per pair. All pairs start together, so the peak
is a synchronized burst. One call produces one line for the entire room.
More pairs and longer encounters increase traffic until the cap binds.
Use --cached 0 to compare the same input without the cache discount.
"""
import argparse
from dataclasses import dataclass, fields
from fractions import Fraction
from decimal import Decimal, InvalidOperation


@dataclass(frozen=True)
class Assumptions:
    turns: int = 6
    max_turns: int = 4
    seconds_per_turn: int = 3
    idle_seconds: int = 15
    context: int = 800
    cached: int = 400
    output: int = 40
    input_rate: Fraction = Fraction("1")
    cached_rate: Fraction = Fraction("0.25")
    output_rate: Fraction = Fraction("4")
    budget: Fraction = Fraction("2")

    def __post_init__(self):
        if any(value < 0 for value in vars(self).values()):
            raise ValueError("All assumptions must be nonnegative")
        if not 1 <= self.seconds_per_turn <= 60:
            raise ValueError("A turn must take 1 to 60 seconds")
        if self.cached > self.context:
            raise ValueError("Cached tokens cannot exceed context size")

    def cost_per_turn(self):
        uncached = self.context - self.cached
        return Fraction(uncached * self.input_rate + self.cached * self.cached_rate
                        + self.output * self.output_rate, 1_000_000)


@dataclass(frozen=True)
class Estimate:
    calls: int
    input_tokens: int
    output_tokens: int
    peak: int
    room_cost: Fraction
    player_cost: Fraction


def simulate(residents, players, settings):
    if residents < 0 or players < 0:
        raise ValueError("Resident and player counts must be nonnegative")
    price = settings.cost_per_turn()
    pairs = residents // 2 if players else 0
    calls = peak = 0
    for _ in range(60):
        # Only visitor activity resets idle time. Finish each line within
        # the minute and never start one at or beyond the idle cutoff.
        for turn in range(min(settings.turns, settings.max_turns)):
            start = turn * settings.seconds_per_turn
            if start >= settings.idle_seconds or start + settings.seconds_per_turn > 60:
                break
            # Reserve a whole line before starting each concurrent call.
            remaining = settings.budget - calls * price
            allowed = min(pairs, remaining // price) if price else pairs
            if not allowed:
                break
            peak = max(peak, allowed)
            calls += allowed
    total = calls * price
    return Estimate(calls, calls * settings.context, calls * settings.output,
                    peak, total, total / players if players else Fraction(0))


def rate(text):
    try:
        amount = Decimal(text)
    except InvalidOperation as exc:
        raise argparse.ArgumentTypeError("Expected a decimal USD amount") from exc
    if not amount.is_finite():
        raise argparse.ArgumentTypeError("Expected a finite USD amount")
    return Fraction(amount)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--residents", type=int, help="override active residents in all scenes")
    parser.add_argument("--players", type=int, help="override listeners in all scenes")
    for field in fields(Assumptions):
        parser.add_argument("--" + field.name.replace("_", "-"), type=rate if field.type is Fraction else int,
                            default=field.default)
    args = vars(parser.parse_args())
    residents = args.pop("residents")
    players = args.pop("players")
    try:
        s = Assumptions(**args)
        rows = []
        for scene, active, listeners in [("Quiet walk", 2, 1), ("Busy market", 20, 8),
                                         ("Crowded event", 100, 40)]:
            n = active if residents is None else residents
            p = listeners if players is None else players
            rows.append((scene, n, p, simulate(n, p, s)))
    except ValueError as exc:
        parser.error(str(exc))

    print("One hour, one encounter per pair per minute, shared across all players.")
    print(f"Turns requested {s.turns}, cap {s.max_turns}, latency {s.seconds_per_turn}s, "
          f"idle cutoff {s.idle_seconds}s after arrival. Peak assumes simultaneous starts.")
    print(f"Tokens per call: {s.context} input ({s.cached} cached), {s.output} output.")
    print(f"Hypothetical USD per million tokens: input {float(s.input_rate):g}, "
          f"cached {float(s.cached_rate):g}, output {float(s.output_rate):g}. "
          f"Hard cap USD {float(s.budget):g}/room-hour.")
    print("Scene          Residents Players Calls   Input Output Peak USD/room-h USD/player-h")
    for scene, n, p, r in rows:
        print(f"{scene:14} {n:9} {p:7} {r.calls:5} {r.input_tokens:7} {r.output_tokens:6} "
              f"{r.peak:4} {float(r.room_cost):10.6f} {float(r.player_cost):12.6f}")


if __name__ == "__main__":
    main()
