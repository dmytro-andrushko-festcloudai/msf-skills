import json
import os
import subprocess
import tempfile
import unittest

REPO = os.environ.get('STOREFRONT_REPO', '')
SCRIPT = os.path.join(os.path.dirname(__file__), '..', 'scripts', 'cards.mjs')


def node(type_, id_, **props):
    return {'type': type_, 'props': {'id': id_, **props}}


def walk(node_):
    yield node_
    for child in node_['props'].get('children', []):
        yield from walk(child)


@unittest.skipUnless(REPO, 'set STOREFRONT_REPO to the storefront checkout')
class Cards(unittest.TestCase):
    def run_cards(self, page, spec):
        with tempfile.TemporaryDirectory() as scratch:
            paths = [os.path.join(scratch, name) for name in ('page.json', 'cards.json')]
            for path, data in zip(paths, (page, spec)):
                with open(path, 'w') as handle:
                    json.dump(data, handle)
            done = subprocess.run([os.path.join(REPO, 'msf/node_modules/.bin/tsx'), SCRIPT, *paths], capture_output=True, text=True)
            with open(paths[0]) as handle:
                return done, json.load(handle)

    def page(self):
        inner = node('Section', 'hits', **{'as': 'section'}, children=[node('ProductList', 'hit-list', source='all')])
        return {'root': {'props': {'title': 'Home'}}, 'content': [inner, node('ProductList', 'new-list', source='newest')]}

    def cards(self, page):
        lists = [n for top in page['content'] for n in walk(top) if n['type'] == 'ProductList']
        return {n['props']['id']: n['props'].get('children', []) for n in lists}

    def test_gives_one_list_the_chosen_layout(self):
        done, page = self.run_cards(self.page(), {'hit-list': {'template': 'compact'}})
        self.assertEqual(done.returncode, 0, done.stderr)
        cards = self.cards(page)
        self.assertEqual([c['type'] for c in cards['hit-list']], ['ProductCard'])
        self.assertEqual(cards['new-list'], [])

    def test_star_gives_every_list_a_card_with_its_own_ids(self):
        done, page = self.run_cards(self.page(), {'*': {'template': 'classic', 'addToCart': 'До кошика'}})
        self.assertEqual(done.returncode, 0, done.stderr)
        blocks = [b for card in self.cards(page).values() for b in walk(card[0])]
        ids = [b['props']['id'] for b in blocks]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual([b['props']['text'] for b in blocks if b['type'] == 'Button'], ['До кошика', 'До кошика'])

    def test_says_when_it_replaces_a_card(self):
        done, page = self.run_cards(self.page(), {'hit-list': {'template': 'minimal'}})
        done, page = self.run_cards(page, {'hit-list': {'template': 'compact'}})
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertIn('hit-list: its card was replaced', done.stderr)

    def test_keeps_the_elements_around_the_card(self):
        page = self.page()
        around = [node('ListControl', 'find', kind='search'), node('ProductCard', 'old', children=[node('Text', 'old-name', text='Name', source='product.name')]), node('ListControl', 'pages', kind='pages')]
        page['content'][1]['props']['children'] = around
        done, page = self.run_cards(page, {'new-list': {'template': 'minimal'}})
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual([c['type'] for c in self.cards(page)['new-list']], ['ListControl', 'ProductCard', 'ListControl'])
        self.assertIn('new-list: its card was replaced', done.stderr)

    def test_puts_a_first_card_above_the_page_buttons(self):
        page = self.page()
        page['content'][1]['props']['children'] = [node('ListControl', 'find', kind='search'), node('Stack', 'end', children=[node('ListControl', 'more', kind='more')])]
        done, page = self.run_cards(page, {'new-list': {'template': 'minimal'}})
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual([c['type'] for c in self.cards(page)['new-list']], ['ListControl', 'ProductCard', 'Stack'])
        self.assertNotIn('replaced', done.stderr)

    def test_refuses_and_leaves_the_page_alone(self):
        for spec, message in (
            ({'nowhere': {'template': 'compact'}}, 'nowhere'),
            ({'hit-list': {'template': 'fancy'}}, 'classic, compact, minimal'),
            ({'hit-list': {'template': 'classic'}}, 'addToCart'),
            ({'hit-list': {'template': 'compact', 'color': 'red'}}, 'color'),
        ):
            done, page = self.run_cards(self.page(), spec)
            self.assertNotEqual(done.returncode, 0, spec)
            self.assertIn(message, done.stderr)
            self.assertEqual(page, self.page())


if __name__ == '__main__':
    unittest.main()
