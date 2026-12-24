import base64
import os
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'scripts'))
import importlib.util  # noqa: E402

spec = importlib.util.spec_from_file_location('site_script', os.path.join(os.path.dirname(__file__), '..', 'scripts', 'site.py'))
script = importlib.util.module_from_spec(spec)
spec.loader.exec_module(script)

PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpVcwAAAABJRU5ErkJggg==')


class Client:
    def __init__(self):
        self.calls = []

    def call(self, method, path, body=None, raw=None, headers=None):
        self.calls.append((method, path, body))
        if path.endswith('/media'):
            return {'uploadUrl': '/upload', 'headers': {}, 'assetId': body['kind']}
        if path.endswith('/complete'):
            kind = path.split('/')[-2]
            return {'asset': {'id': kind, 'url': f'/media/t/{kind}.png'}}
        return None


class Branding(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)

    def file(self, name, data=PNG):
        path = os.path.join(self.folder.name, name)
        with open(path, 'wb') as handle:
            handle.write(data)
        return path

    def test_sets_the_logo_and_the_favicon(self):
        client = Client()
        script.set_branding(client, 's1', self.file('logo.png'), self.file('icon.png'), 'Acme')
        self.assertEqual(client.calls[-1], ('PATCH', '/api/stores/s1', {'settings': {'branding': {
            'logo': {'mediaId': 'logo', 'src': '/media/t/logo.png', 'alt': 'Acme'},
            'favicon': {'mediaId': 'favicon', 'src': '/media/t/favicon.png'}}}}))

    def test_turns_another_picture_format_into_a_png_favicon(self):
        client = Client()
        with mock.patch.object(script.subprocess, 'run', side_effect=lambda args, **_: open(args[-1], 'wb').write(PNG)):
            script.set_branding(client, 's1', None, self.file('favicon.ico', b'ico'), None)
        sent = client.calls[0][2]
        self.assertEqual((sent['filename'], sent['mimeType'], sent['kind']), ('favicon.png', 'image/png', 'favicon'))
        self.assertNotIn('logo', client.calls[-1][2]['settings']['branding'])

    def test_refuses_an_svg_favicon_with_what_to_do(self):
        with self.assertRaises(SystemExit) as stop:
            script.set_branding(Client(), 's1', None, self.file('icon.svg', b'<svg/>'), None)
        self.assertIn('PNG', str(stop.exception))


class Contact(unittest.TestCase):
    def test_saves_only_what_was_given(self):
        client = Client()
        script.set_contact(client, 's1', '+380000000000', None)
        self.assertEqual(client.calls, [('PATCH', '/api/stores/s1', {'settings': {'contact': {'phone': '+380000000000'}}})])

    def test_refuses_to_save_nothing(self):
        client = Client()
        with self.assertRaises(SystemExit):
            script.set_contact(client, 's1', None, None)
        self.assertEqual(client.calls, [])


if __name__ == '__main__':
    unittest.main()
