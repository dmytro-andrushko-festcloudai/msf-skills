import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'scripts'))
from typography import family_name, match


def sample(tag, size, chars, weight=400, line=None, family='Montserrat', transform='none'):
    return {'tag': tag, 'family': family, 'size': size, 'line': line or size * 1.5, 'weight': weight, 'chars': chars, 'transform': transform, 'spacing': 0}


class Match(unittest.TestCase):
    def test_body_is_the_size_with_the_most_text(self):
        result = match([sample('p', 14, 900), sample('p', 18, 100)])
        self.assertEqual(result['type']['body'], {'size': 14, 'line': 21})

    def test_headings_are_ordered_by_size(self):
        result = match([sample('p', 14, 900), sample('h2', 24, 40, 700, 32), sample('h1', 40, 20, 700, 48), sample('div', 19, 30, 600)])
        self.assertEqual([result['type'][v]['size'] for v in ('h1', 'h2', 'h3')], [40, 24, 19])

    def test_values_are_clamped_to_what_the_theme_accepts(self):
        result = match([sample('p', 10, 900, line=10), sample('h1', 120, 10, line=100)])
        self.assertEqual(result['type']['body'], {'size': 12, 'line': 18})
        self.assertEqual(result['type']['h1'], {'size': 96, 'line': 96})

    def test_families_of_headings_and_text_are_separate(self):
        result = match([sample('p', 14, 900, family='"Open Sans", sans-serif'), sample('h1', 40, 20, family="'__Lora_a1b2c3', serif")])
        self.assertEqual(result['families'], {'heading': 'Lora', 'body': 'Open Sans'})

    def test_every_source_style_names_its_variant_and_what_the_theme_cannot_hold(self):
        result = match([sample('p', 14, 900), sample('h1', 40, 20, 400, transform='uppercase')])
        heading = next(s for s in result['styles'] if s['size'] == 40)
        self.assertEqual(heading['variant'], 'h1')
        self.assertEqual(heading['customCss'], 'font-weight: 400; text-transform: uppercase;')

    def test_a_style_names_its_font_only_when_it_is_not_the_one_of_the_site(self):
        result = match([sample('p', 16, 900), sample('h1', 90, 60, family='Vesnina'), sample('h2', 60, 40, family='Vesnina'), sample('h3', 24, 30, 600)])
        self.assertEqual(result['families'], {'heading': 'Vesnina', 'body': 'Montserrat'})
        self.assertEqual(result['fonts'], {'h3': 'Montserrat'})

    def test_a_text_in_another_font_than_its_style_says_which_one_to_take(self):
        result = match([sample('p', 16, 900), sample('h1', 90, 60, 700, family='Vesnina'), sample('p', 90, 20, 700)])
        other = next(s for s in result['styles'] if s['size'] == 90 and s['family'] == 'Montserrat')
        self.assertEqual(other['customCss'], 'font-family: var(--font-body);')

    def test_a_site_has_at_most_four_fonts_and_the_rest_are_named(self):
        result = match([sample('p', 16, 900, family='A'), sample('h1', 90, 90, family='B'), sample('h2', 60, 50, family='C'), sample('h3', 40, 30, family='D'), sample('h4', 24, 10, family='E')])
        self.assertEqual(result['fonts'], {'h2': 'C', 'h3': 'D'})
        self.assertEqual(result['droppedFonts'], {'h4': 'E'})

    def test_larger_running_text_takes_the_text_styles_not_the_headings(self):
        result = match([sample('p', 16, 500), sample('p', 22, 700), sample('h3', 20, 300), sample('p', 18, 200), sample('h1', 90, 20, 700), sample('h2', 40, 20, 700)])
        self.assertEqual({v: t['size'] for v, t in result['type'].items()}, {'h1': 90, 'h2': 40, 'body-1': 22, 'body-2': 20, 'body-lg': 18, 'body': 16})

    def test_labels_and_words_repeated_on_every_page_do_not_decide_the_body(self):
        menu = {**sample('a', 14, 300), 'value': 'Menu'}
        result = match([sample('p', 16, 400), sample('label', 14, 900), menu, menu, menu])
        self.assertEqual(result['type']['body']['size'], 16)

    def test_a_style_keeps_its_exact_size_on_every_screen(self):
        title = {**sample('h1', 158, 20, 700, line=120), 'sizes': {'768': [100, 80], '390': [64, 60]}}
        result = match([sample('p', 16, 900), title])
        style = next(s for s in result['styles'] if s['size'] == 158)
        self.assertEqual(style['customCss'], 'font-size: 158px; line-height: 120px; @tablet { font-size: 100px; line-height: 80px; } @mobile { font-size: 64px; line-height: 60px; }')

    def test_a_size_that_does_not_change_needs_no_css(self):
        text = {**sample('p', 16, 900), 'sizes': {'768': [16, 24], '390': [16, 24]}}
        self.assertEqual(match([text])['styles'][0]['customCss'], '')

    def test_family_name(self):
        self.assertEqual(family_name('__Montserrat_Fallback_5f, sans-serif'), 'Montserrat')


if __name__ == '__main__':
    unittest.main()
