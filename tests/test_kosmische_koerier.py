import unittest

from kosmische_koerier import GameState


class ComboScoringTests(unittest.TestCase):
    def setUp(self):
        self.state = GameState()
        self.state.drones = []
        self.state.shield_pickup = None

    def collect_crystal(self):
        self.state.crystals = [self.state.player.copy()]
        self.state.step(0.01, set())

    def test_combo_increases_score_and_caps_multiplier(self):
        for _ in range(6):
            self.collect_crystal()

        self.assertEqual(self.state.score, 2000)
        self.assertEqual(self.state.combo, 6)
        self.assertEqual(self.state.best_combo, 6)
        self.assertEqual(self.state.collection_text, "+500  •  COMBO x6")

    def test_combo_expires_after_collection_window(self):
        self.collect_crystal()
        self.collect_crystal()

        for _ in range(70):
            self.state.step(0.05, set())

        self.assertEqual(self.state.combo, 0)
        self.assertEqual(self.state.score, 300)

    def test_old_saves_load_with_zeroed_combo_data(self):
        save = self.state.to_dict()
        for key in ("score", "combo", "best_combo", "combo_time"):
            del save[key]

        loaded = GameState()
        loaded.load_dict(save)

        self.assertEqual(loaded.score, 0)
        self.assertEqual(loaded.combo, 0)
        self.assertEqual(loaded.best_combo, 0)
        self.assertEqual(loaded.combo_time, 0)

    def test_score_and_combo_survive_save_load_and_level_change(self):
        self.collect_crystal()
        self.collect_crystal()
        loaded = GameState()
        loaded.load_dict(self.state.to_dict())

        self.assertEqual(loaded.score, 300)
        self.assertEqual(loaded.combo, 2)
        loaded.next_level()

        self.assertEqual(loaded.score, 300)
        self.assertEqual(loaded.best_combo, 2)
        self.assertEqual(loaded.combo, 0)


if __name__ == "__main__":
    unittest.main()
