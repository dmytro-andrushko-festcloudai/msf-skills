import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'scripts'))
import build  # noqa: E402


def zone(name):
    return {'type': 'Stack', 'props': {'id': name, 'children': []}}


class Store:
    def __init__(self):
        self.saved = None

    def call(self, method, path, body=None, raw=None, headers=None):
        if method == 'GET':
            return {'data': {'root': {'props': {'title': 'Old'}}, 'content': [zone('site-header'), build.text('old', 'x'), zone('site-footer')]}}
        self.saved = body['data']
        return {'number': 2}


class Builders(unittest.TestCase):
    def test_a_column_takes_the_full_width_up_to_its_limit(self):
        props = build.column('col', [], 996)['props']
        self.assertEqual((props['widthMode'], props['width'], props['maxWidth'], props['margin']), ('fixed', '100%', '996px', '0 auto'))

    def test_grids_and_carousels_get_a_width_so_they_neither_shrink_nor_stretch_the_phone(self):
        grid = build.block('Grid', 'g', columns=2, children=[])
        carousel = build.block('Carousel', 'c', children=[])
        build.finish([build.section('s', 'S', [grid, carousel])])
        self.assertEqual((grid['props']['widthMode'], grid['props']['width']), ('fixed', '100%'))
        self.assertEqual(carousel['props']['width'], '100%')
        self.assertIn('min-width: 0;', carousel['props']['customCss'])

    def test_a_carousel_of_products_nested_in_two_stacks_is_refused(self):
        products = build.block('ProductList', 'p', layout='carousel', children=[])
        with self.assertRaisesRegex(ValueError, 'p: .*carousel'):
            build.finish([build.section('s', 'S', [build.column('col', [products])])])

    def test_the_header_and_the_footer_are_changed_in_place_and_saved_with_the_rest_of_the_page(self):
        store = Store()
        logo = {'mediaId': 'm', 'src': '/media/x.png'}

        def change(header, footer):
            footer['children'] = [build.picture_link('insta', logo, 'https://instagram.com/x', 'Instagram', 44, 44)]

        build.edit_zones(store, 'site', change)
        self.assertEqual([n['props']['id'] for n in store.saved['content']], ['site-header', 'old', 'site-footer'])
        props = store.saved['content'][-1]['props']['children'][0]['props']
        self.assertEqual((props['width'], props['height'], props['alt'], props['onClick']), ('44px', '44px', 'Instagram', {'kind': 'link', 'href': 'https://instagram.com/x', 'newTab': True}))

    def test_an_id_used_twice_is_refused(self):
        with self.assertRaisesRegex(ValueError, 'twice'):
            build.finish([build.text('a', 'x'), build.text('a', 'y')])

    def test_a_title_states_its_size_on_a_tablet_and_a_phone(self):
        css = build.title('t', 'Hi', tablet=(64, 64), mobile=(40, 44))['props']['customCss']
        self.assertEqual(css, '@tablet { font-size: 64px; line-height: 64px; } @mobile { font-size: 40px; line-height: 44px; }')

    def test_a_page_keeps_the_shared_header_and_footer(self):
        store = Store()
        build.put(store, 'site-1', 'about', [build.text('new', 'y')], title='About')
        self.assertEqual([n['props']['id'] for n in store.saved['content']], ['site-header', 'new', 'site-footer'])
        self.assertEqual(store.saved['root']['props']['title'], 'About')


class Payload(unittest.TestCase):
    def test_reads_the_text_a_page_sends_beside_its_markup(self):
        page = '<script>self.__next_f.push([1,"{\\"answer\\":\\"Yes\\"}"])</script>'
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, 'page.html')
            with open(path, 'w') as handle:
                handle.write(page)
            self.assertEqual(json.loads(build.payload(path)), {'answer': 'Yes'})


if __name__ == '__main__':
    unittest.main()
