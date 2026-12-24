import importlib.util
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'scripts'))

spec = importlib.util.spec_from_file_location('site_script', os.path.join(os.path.dirname(__file__), '..', 'scripts', 'site.py'))
script = importlib.util.module_from_spec(spec)
spec.loader.exec_module(script)


class Server:
    def __init__(self):
        self.sent = []

    def call(self, method, path, body=None):
        if path == '/api/workgroups':
            return {'workgroups': [{'id': 'wg-1', 'name': 'Sweets'}, {'id': 'wg-2', 'name': 'Tools'}]}
        if path == '/api/workgroups/wg-1/collections':
            return {'collections': [{'id': 'col-9', 'name': 'Summer', 'productCount': 4}]}
        if path == '/api/provision':
            self.sent.append(body)
            return {'status': 'done', 'storeId': 's-1', 'seededProducts': {'products': 4}}
        raise AssertionError(path)


class Create(unittest.TestCase):
    def test_binds_the_collection_chosen_by_name_or_id(self):
        for workgroup, collection in (('Sweets', 'Summer'), ('wg-1', 'col-9')):
            server = Server()
            job = script.create(server, 'Shop', 'shop', workgroup, collection)
            self.assertEqual((server.sent[0]['workgroupId'], server.sent[0]['collectionId']), ('wg-1', 'col-9'))
            self.assertEqual(job['seededProducts'], {'products': 4})

    def test_without_a_choice_nothing_of_the_product_list_is_read_or_sent(self):
        server = Server()
        script.create(server, 'Shop', 'shop', None, None)
        self.assertNotIn('workgroupId', server.sent[0])
        self.assertNotIn('collectionId', server.sent[0])

    def test_half_a_choice_or_an_unknown_name_creates_nothing(self):
        for workgroup, collection, said in (('Sweets', None, 'both'), (None, 'Summer', 'both'), ('Sweets', 'Sumer', 'Similar: Summer'), ('Toolz', 'Summer', 'Similar: Tools')):
            server = Server()
            with self.assertRaises(SystemExit) as stopped:
                script.create(server, 'Shop', 'shop', workgroup, collection)
            self.assertIn(said, str(stopped.exception))
            self.assertEqual(server.sent, [])


def groups(*names):
    return [{'id': f'wg-{i}', 'name': name} for i, name in enumerate(names)]


class Search(unittest.TestCase):
    found = groups('Sweet Factory', 'Sweets Kyiv', 'Tools', 'Garden', 'Солодощі Львів', *[f'Office {i}' for i in range(40)])

    def names(self, wanted):
        return [item['name'] for item in script.similar(self.found, wanted)]

    def test_offers_the_few_closest_names_for_a_typo_a_part_or_another_case(self):
        self.assertEqual(set(self.names('sweet')[:2]), {'Sweets Kyiv', 'Sweet Factory'})
        self.assertEqual(self.names('Gardn'), ['Garden'])
        self.assertEqual(self.names('солодощи')[0], 'Солодощі Львів')
        self.assertEqual(len(self.names('office')), 5)
        self.assertEqual(self.names('zzzzqqq'), [])

    def test_a_name_in_another_case_is_the_same_name(self):
        self.assertEqual(script.chosen(self.found, ' tools ', 'workgroup'), 'wg-2')

    def test_a_name_close_to_one_is_offered_not_taken(self):
        with self.assertRaises(SystemExit) as stopped:
            script.chosen(self.found, 'Tool', 'workgroup')
        self.assertIn('Similar: Tools', str(stopped.exception))
        self.assertNotIn('Office 7', str(stopped.exception))

    def test_two_of_the_same_name_are_told_apart_by_id(self):
        twice = groups('Tools', 'Tools')
        with self.assertRaises(SystemExit) as stopped:
            script.chosen(twice, 'Tools', 'workgroup')
        self.assertIn('wg-0, wg-1', str(stopped.exception))
        self.assertEqual(script.chosen(twice, 'wg-1', 'workgroup'), 'wg-1')

if __name__ == '__main__':
    unittest.main()
