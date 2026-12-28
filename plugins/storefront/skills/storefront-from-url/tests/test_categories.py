import importlib.util
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'scripts'))

spec = importlib.util.spec_from_file_location('site_script', os.path.join(os.path.dirname(__file__), '..', 'scripts', 'site.py'))
script = importlib.util.module_from_spec(spec)
spec.loader.exec_module(script)


class Categories(unittest.TestCase):
    def test_gives_the_address_of_each_category_and_what_is_in_it(self):
        categories = [{'id': 'c-1', 'name': 'Liqueur', 'slug': 'liqueur'}, {'id': 'c-2', 'name': 'Drinks', 'slug': 'drinks'},
                      {'id': 'c-3', 'name': 'Empty', 'slug': 'empty'}]
        products = [{'name': f'Bottle {i}', 'categoryIds': ['c-2']} for i in range(1, 8)]
        products.append({'name': 'Gift set', 'categoryIds': ['c-1', 'c-2']})
        products.append({'name': 'Loose'})
        self.assertEqual(script.category_lines(categories, products), [
            '/categories/liqueur  Liqueur  (1 product): Gift set',
            '/categories/drinks  Drinks  (8 products): Bottle 1, Bottle 2, Bottle 3, Bottle 4, Bottle 5, …',
            '/categories/empty  Empty  (0 products)',
        ])


if __name__ == '__main__':
    unittest.main()
