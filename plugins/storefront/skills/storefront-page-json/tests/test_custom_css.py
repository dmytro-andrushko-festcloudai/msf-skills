import json
import os
import re
import subprocess
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.environ.get('STOREFRONT_REPO', '')
DOCS = os.path.join(HERE, '..', 'references')


@unittest.skipUnless(REPO, 'set STOREFRONT_REPO to check against the real rules')
class DocsAgainstSchema(unittest.TestCase):
    def ask(self, body):
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, 'check.mts')
            with open(path, 'w') as handle:
                handle.write(body)
            done = subprocess.run([os.path.join(REPO, 'poc/node_modules/.bin/tsx'), path], capture_output=True, text=True)
        self.assertEqual(done.returncode, 0, done.stderr)
        return json.loads(done.stdout)

    def test_every_recipe_passes_the_real_rules(self):
        with open(os.path.join(DOCS, 'custom-css.md')) as handle:
            recipes = re.findall(r'```css\n(.*?)```', handle.read(), re.S)
        self.assertGreater(len(recipes), 6)
        source = os.path.join(REPO, 'poc/packages/block-schema/src/custom-css.ts')
        issues = self.ask(f'import {{ parseCustomCss }} from {json.dumps(source)};\n'
                          f'console.log(JSON.stringify({json.dumps(recipes)}.flatMap((c) => parseCustomCss(c).issues.map((i) => i.message))));')
        self.assertEqual(issues, [])

    def test_the_example_page_uses_blocks_that_exist(self):
        with open(os.path.join(DOCS, 'page-json.md')) as handle:
            page = json.loads(re.search(r'```json\n(.*?)```', handle.read(), re.S).group(1))
        types = [block['type'] for block in page['data']['content']]
        source = os.path.join(REPO, 'poc/packages/block-schema/src/index.ts')
        unknown = self.ask(f'import * as s from {json.dumps(source)};\n'
                           f'const known = (t) => Object.values(s).some((v) => v && typeof v === "object" && Object.hasOwn(v, t) && v[t]?.schema);\n'
                           f'console.log(JSON.stringify({json.dumps(types)}.filter((t) => !known(t))));')
        self.assertEqual(unknown, [])


if __name__ == '__main__':
    unittest.main()
