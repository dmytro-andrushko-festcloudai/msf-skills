import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'scripts'))

import links  # noqa: E402


def node(type_, id_, **props):
    return {'type': type_, 'props': {'id': id_, **props}}


def to(href):
    return {'kind': 'link', 'href': href}


class Server:
    slugs = ('home', 'about', '404', 'products', 'product', 'category', 'cart', 'checkout', 'order')

    def __init__(self, **pages):
        self.pages = pages

    def call(self, method, path):
        path = path.split('?')[0]
        if '/pages/' in path:
            return {'data': {'content': self.pages.get(path.rsplit('/', 1)[1], [])}}
        if path.endswith('/pages'):
            return {'pages': [{'slug': slug} for slug in self.slugs]}
        if path.endswith('/categories'):
            return {'categories': [{'id': 'cat-1', 'name': 'Drinks', 'slug': 'drinks'}]}
        if path.endswith('/products'):
            return {'products': [{'id': 'p-1', 'name': 'Cherry'}]}
        raise AssertionError(path)


class Links(unittest.TestCase):
    def broken(self, *blocks):
        return [(where, what) for _, where, what in links.check(Server(home=list(blocks)), 'store')]

    def test_accepts_every_address_the_site_answers(self):
        good = ('/', '/about', '/about?from=menu', '/about#team', '/products', '/products/p-1', '/cart', '/checkout',
                '/categories/drinks', '/uk/about', '#top', 'https://example.com/category/x')
        self.assertEqual(self.broken(*[node('Stack', f's{i}', onClick=to(href)) for i, href in enumerate(good)]), [])

    def test_names_every_address_that_answers_404(self):
        bad = ('/category/drinks', '/categories/sweets', '/categories', '/category', '/product', '/order', '/404',
               '/nothing', '/products/p-9', '/about/team')
        found = self.broken(*[node('Stack', f's{i}', onClick=to(href)) for i, href in enumerate(bad)])
        self.assertEqual(found, [(f's{i}', href) for i, href in enumerate(bad)])

    def test_looks_at_nested_blocks_and_at_links_kept_outside_on_click(self):
        inner = node('Stack', 'row', children=[node('Checkbox', 'agree', href='/rules')])
        trail = node('Breadcrumbs', 'trail', items=[{'label': 'Home', 'href': '/start'}])
        self.assertEqual(self.broken(inner, trail), [('agree', '/rules'), ('trail', '/start')])

    def test_names_a_category_the_site_does_not_have(self):
        tiles = node('CategoryTiles', 'tiles', categories=['drinks', 'sweets'])
        shelf = node('ProductList', 'shelf', category='gifts')
        rest = [node('ProductList', f'ok{i}', category=value) for i, value in enumerate(('all', 'current', 'drinks'))]
        self.assertEqual(self.broken(tiles, shelf, *rest), [('tiles', '/categories/sweets'), ('shelf', '/categories/gifts')])

    def test_says_on_which_page_and_reports_a_shared_block_once(self):
        header = node('Link', 'menu-1', onClick=to('/sale'))
        found = links.check(Server(home=[header], about=[header]), 'store')
        self.assertEqual(found, [('home', 'menu-1', '/sale')])


if __name__ == '__main__':
    unittest.main()
