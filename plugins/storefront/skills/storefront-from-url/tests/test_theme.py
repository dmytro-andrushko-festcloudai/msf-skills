import copy
import importlib.util
import os
import unittest

spec = importlib.util.spec_from_file_location('site_script', os.path.join(os.path.dirname(__file__), '..', 'scripts', 'site.py'))
script = importlib.util.module_from_spec(spec)
spec.loader.exec_module(script)

STORED = {
    'colors': {}, 'neutrals': {'bg': '#fff', 'surface': '#fff', 'text': '#000'},
    'fonts': {'heading': 'own:brand', 'body': 'Montserrat'}, 'ownFonts': [{'id': 'brand', 'name': 'Vesnina'}, {'id': 'hand', 'name': 'Hand'}, {'id': 'script', 'name': 'Hand Script'}],
}


def matched(**fonts):
    return {'families': {'heading': '__brandHeading', 'body': 'Montserrat'}, 'fonts': fonts, 'type': {'h1': {'size': 90, 'line': 90}, 'h3': {'size': 24, 'line': 30}}}


class FontOfAStyle(unittest.TestCase):
    def theme(self, **fonts):
        return script.merged_theme(copy.deepcopy(STORED), matched(**fonts), {}, ['Lora', 'Montserrat'])

    def test_takes_the_text_or_the_heading_font_of_the_site(self):
        self.assertEqual(self.theme(h3='Montserrat')['type'], {'h1': {'size': 90, 'line': 90}, 'h3': {'size': 24, 'line': 30, 'font': 'Montserrat'}})
        self.assertEqual(self.theme(h3='__brandHeading')['type']['h3']['font'], 'own:brand')

    def test_takes_a_shared_or_an_uploaded_font_by_its_name(self):
        self.assertEqual(self.theme(h3='Lora')['type']['h3']['font'], 'Lora')
        self.assertEqual(self.theme(h3='HandScript')['type']['h3']['font'], 'own:script')
        self.assertEqual(self.theme(h3='hand')['type']['h3']['font'], 'own:hand')

    def test_leaves_out_a_font_the_site_does_not_have(self):
        self.assertNotIn('font', self.theme(h3='Comic Sans')['type']['h3'])

    def test_takes_the_two_site_fonts_by_name(self):
        wanted = {'fonts': {'heading': 'Hand Script', 'body': 'Lora'}}
        self.assertEqual(script.merged_theme(copy.deepcopy(STORED), None, wanted, ['Lora'])['fonts'], {'heading': 'own:script', 'body': 'Lora'})


if __name__ == '__main__':
    unittest.main()
