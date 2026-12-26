"""Small, synthetic checks for the single-date demonstration import."""
import unittest

from admin_demo import chain, affiliation


class OwnershipTests(unittest.TestCase):
    def setUp(self):
        self.tree = {
            'G': ('GROUP', ''), 'U': ('COMPANY', 'G'), 'V': ('COMPANY', 'U'),
            'A': ('DEPARTMENT', 'V'), 'B': ('DEPARTMENT', 'A')
        }

    def test_nearest_company_and_nested_department(self):
        self.assertEqual(chain(self.tree, 'B'), ['B', 'A', 'V', 'U', 'G'])
        self.assertEqual(affiliation(self.tree, 'V', 'B'), 'B')
        with self.assertRaises(ValueError):
            affiliation(self.tree, 'U', 'B')

    def test_missing_department_never_defaults_to_company(self):
        self.assertIsNone(affiliation(self.tree, 'U', ''))
        for code in ['U', 'X', 'G']:
            with self.assertRaises(ValueError):
                affiliation(self.tree, 'U', code)

    def test_broken_tree(self):
        for parent in ['B', 'unknown', '']:
            self.tree['A'] = ('DEPARTMENT', parent)
            with self.assertRaises(ValueError):
                chain(self.tree, 'B')


if __name__ == '__main__':
    unittest.main()
