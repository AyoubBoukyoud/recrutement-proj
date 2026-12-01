import importlib.util
import pathlib
import unittest

spec = importlib.util.spec_from_file_location('evaluation', pathlib.Path(__file__).with_name('evaluate-language-grades.py'))
evaluation = importlib.util.module_from_spec(spec)
spec.loader.exec_module(evaluation)


class EvaluationTest(unittest.TestCase):
    def sample(self, identity, human, predicted):
        return dict(sample_id=identity, level='B2', skill='writing', human_pass=human, predicted_pass=predicted)

    def test_reports_false_passes_and_false_failures_separately(self):
        result = evaluation.evaluate([self.sample('a', True, True), self.sample('b', True, False), self.sample('c', False, True), self.sample('d', False, False)])
        row = result['results'][0]
        self.assertEqual(row['agreement'], .5)
        self.assertEqual(row['false_pass_rate'], .5)
        self.assertEqual(row['false_fail_rate'], .5)
        self.assertEqual(len(result['missing']), 23)

    def test_unmeasured_negative_population_has_no_invented_rate(self):
        row = evaluation.evaluate([self.sample('a', True, True)])['results'][0]
        self.assertIsNone(row['false_pass_rate'])

    def test_incomplete_duplicate_or_empty_ratings_are_rejected(self):
        for dataset in [[], [self.sample('a', None, True)], [self.sample('a', True, True)] * 2]:
            with self.assertRaises(ValueError):
                evaluation.evaluate(dataset)


if __name__ == '__main__':
    unittest.main()
