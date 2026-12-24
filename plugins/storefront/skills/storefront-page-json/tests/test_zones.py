import json
import os
import subprocess
import tempfile
import unittest

REPO = os.environ.get('STOREFRONT_REPO', '')
SCRIPT = os.path.join(os.path.dirname(__file__), '..', 'scripts', 'zones.mjs')


def node(type_, id_, **props):
    return {'type': type_, 'props': {'id': id_, **props}}


@unittest.skipUnless(REPO, 'set STOREFRONT_REPO to the storefront checkout')
class Zones(unittest.TestCase):
    def run_zones(self, page, spec):
        with tempfile.TemporaryDirectory() as scratch:
            paths = [os.path.join(scratch, name) for name in ('page.json', 'zones.json')]
            for path, data in zip(paths, (page, spec)):
                with open(path, 'w') as handle:
                    json.dump(data, handle)
            done = subprocess.run([os.path.join(REPO, 'poc/node_modules/.bin/tsx'), SCRIPT, *paths], capture_output=True, text=True)
            with open(paths[0]) as handle:
                return done, json.load(handle)

    def page(self):
        hero = node('Section', 'hero', **{'as': 'section'}, children=[])
        old = node('Stack', 'site-header', **{'as': 'header'}, children=[node('Text', 'promo', text='Free delivery')])
        return {'root': {'props': {'title': 'Home'}}, 'content': [old, hero]}

    def blocks(self, zone):
        out = {}
        for child in zone['props'].get('children', []):
            out[child['type']] = child['props']
            out.update(self.blocks(child))
        return out

    def test_writes_the_chosen_layouts_cart_icon_and_menus(self):
        done, page = self.run_zones(self.page(), {
            'header': {'template': 'classic', 'cartIcon': 'bag', 'settings': {'headerScroll': 'sticky'}},
            'footer': {'template': 'simple', 'copyright': '© Brand'},
            'nav': {'main': [{'label': 'Shop', 'href': '/products'}]},
        })
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual([n['props']['id'] for n in page['content']], ['site-header', 'hero', 'site-footer'])
        header = page['content'][0]
        self.assertEqual(header['props']['headerScroll'], 'sticky')
        self.assertNotIn('headerOverlay', header['props'])
        self.assertEqual(self.blocks(header)['CartLink']['icon'], 'bag')
        self.assertEqual(page['root']['props']['siteNav']['main'][0]['label'], 'Shop')
        self.assertIn('Text promo', done.stderr)

    def icons(self, page):
        row = self.find(page['content'][-1], 'site-footer-social')
        return [(c['props']['icon'], c['props']['ariaLabel'], c['props']['onClick']['href']) for c in row['props']['children']]

    def find(self, zone, id_):
        if zone['props']['id'] == id_:
            return zone
        return next((hit for hit in (self.find(c, id_) for c in zone['props'].get('children', [])) if hit), None)

    def test_writes_social_links_as_icons_with_names_and_keeps_them_and_the_menu_look(self):
        done, page = self.run_zones(self.page(), {'footer': {
            'template': 'wide',
            'social': [{'icon': 'instagram', 'href': 'https://instagram.com/name'}],
            'menus': {'footer': {'gap': '24px', 'link': {'padding': '8px'}}},
        }})
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual(self.icons(page), [('instagram', 'Instagram', 'https://instagram.com/name')])
        self.assertNotIn('social', page['root']['props'].get('siteNav', {}))

        done, page = self.run_zones(page, {'footer': {'template': 'simple'}})
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual(self.icons(page), [('instagram', 'Instagram', 'https://instagram.com/name')])
        menu = self.find(page['content'][-1], 'site-footer-menu')['props']
        self.assertEqual((menu['gap'], menu['children'][0]['props']['padding']), ('24px', '8px'))

    def test_social_links_are_not_part_of_the_menus(self):
        done, _ = self.run_zones(self.page(), {'nav': {'social': [{'icon': 'instagram', 'href': 'https://instagram.com/name'}]}})
        self.assertNotEqual(done.returncode, 0)
        self.assertIn('footer.social', done.stderr)

    def test_limits_the_row_of_a_header_and_puts_it_in_the_middle(self):
        done, page = self.run_zones(self.page(), {'header': {'template': 'split', 'row': {'maxWidth': '1248px', 'padding': '16px 40px', 'gap': '40px'}}})
        self.assertEqual(done.returncode, 0, done.stderr)
        row = page['content'][0]['props']['children'][0]['props']
        self.assertEqual({k: row[k] for k in ('maxWidth', 'margin', 'padding', 'gap')}, {'maxWidth': '1248px', 'margin': '0 auto', 'padding': '16px 40px', 'gap': '40px'})
        self.assertIn('padding', row['adaptive']['tablet'])

    def test_limits_every_row_of_a_footer_with_its_line(self):
        done, page = self.run_zones(self.page(), {'footer': {'template': 'wide', 'row': {'maxWidth': '1200px', 'gap': '80px'}, 'settings': {'bgColor': 'var(--color-bg)', 'gap': '20px'}}})
        self.assertEqual(done.returncode, 0, done.stderr)
        footer = page['content'][-1]['props']
        self.assertEqual((footer['bgColor'], footer['gap']), ('var(--color-bg)', '20px'))
        self.assertEqual([(c['props']['maxWidth'], c['props']['margin']) for c in footer['children']], [('1200px', '0 auto')] * 3)
        # In a column, margins of auto shrink a block to its content unless it has a width.
        self.assertEqual([(c['props']['widthMode'], c['props']['width']) for c in footer['children']], [('fixed', '100%')] * 3)
        self.assertEqual(footer['children'][0]['props']['gap'], '80px')
        self.assertNotIn('gap', footer['children'][1]['props'])

    def test_refuses_a_row_setting_it_does_not_know(self):
        done, page = self.run_zones(self.page(), {'header': {'template': 'split', 'row': {'customCss': 'x'}}})
        self.assertNotEqual(done.returncode, 0)
        self.assertIn('header.row', done.stderr)
        self.assertEqual(page, self.page())

    def test_a_refused_value_leaves_the_file_as_it_was(self):
        done, page = self.run_zones(self.page(), {'header': {'template': 'classic', 'cartIcon': 'trolley'}})
        self.assertNotEqual(done.returncode, 0)
        self.assertIn('Choose an icon', done.stderr)
        self.assertEqual(page, self.page())


if __name__ == '__main__':
    unittest.main()
