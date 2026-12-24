"""python -m unittest discover -s model"""
import random
import unittest

from model import BPS, STEP_BPS, STEPS, UNIT, run

NAV = 10_500_000                              # $1.05
ADA, BOLA = (60_000 * UNIT, 20), (40_000 * UNIT, 10)     # accept 1.00% and 0.50%


class Examples(unittest.TestCase):
    def test_worked_example_in_the_prd(self):
        o, sellers, _ = run([ADA, BOLA], [(42_000 * UNIT, 4), (31_500 * UNIT, 12)], NAV)
        self.assertEqual(o.units // UNIT, 70_261)
        self.assertEqual([c // UNIT for c, _ in sellers], [44_100, 29_400])

    def test_worked_example_with_one_buyer(self):
        o, sellers, _ = run([ADA, BOLA], [(42_000 * UNIT, 4)], NAV)
        self.assertEqual(o.units // UNIT, 40_080)
        self.assertEqual([c // UNIT for c, _ in sellers], [25_200, 16_800])

    def test_a_tiny_expensive_bid_does_not_move_the_price(self):
        plain, _, _ = run([ADA, BOLA], [(42_000 * UNIT, 4)], NAV)
        o, _, _ = run([ADA, BOLA], [(42_000 * UNIT, 4), (UNIT, 40)], NAV)
        self.assertAlmostEqual(o.cash / o.units, plain.cash / plain.units, places=6)

    def test_strict_sellers_still_trade_with_the_cheap_buyer(self):
        o, _, _ = run([(100_000 * UNIT, 10)], [(50_000 * UNIT, 2), (50_000 * UNIT, 40)], NAV)
        self.assertEqual(o.last, 2)
        self.assertEqual(o.cash, 50_000 * UNIT)


class RandomRounds(unittest.TestCase):
    def test_rules_hold(self):
        rng = random.Random(7)
        for _ in range(8_000):
            nav = rng.randint(UNIT // 2, 3 * UNIT)
            big = rng.choice([50, 10**4, 10**13])
            sellers = [(rng.randint(1, big), rng.randrange(STEPS)) for _ in range(rng.randint(1, 7))]
            buyers = [(rng.randint(1, big), rng.randrange(STEPS)) for _ in range(rng.randint(1, 7))]
            o, s, b = run(sellers, buyers, nav)
            self.assertTrue(all(x >= 0 for row in s + b for x in row))
            self.assertLessEqual(sum(x[1] for x in s) + sum(x[0] for x in b), sum(q for q, _ in sellers))
            self.assertLessEqual(sum(x[0] for x in s) + sum(x[1] for x in b), sum(q for q, _ in buyers))
            for (q, limit), (cash, _) in zip(sellers, s):
                if cash:
                    self.assertGreaterEqual(o.cash * UNIT * BPS, o.units * nav * (BPS - limit * STEP_BPS))
            self.assertEqual(run(sellers[::-1], buyers[::-1], nav)[1][::-1], s)
            q, limit = sellers[0]
            if q >= 10:
                parts = [(q // 10, limit)] * 9 + [(q - 9 * (q // 10), limit)]
                split = run(parts + sellers[1:], buyers, nav)[1][:10]
                self.assertLessEqual(abs(sum(x[0] for x in split) - s[0][0]), 10)
                self.assertLessEqual(abs(sum(x[1] for x in split) - s[0][1]), 10)


if __name__ == "__main__":
    unittest.main()
