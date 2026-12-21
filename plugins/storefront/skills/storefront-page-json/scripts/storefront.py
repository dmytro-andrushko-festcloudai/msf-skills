#!/usr/bin/env python3
"""Talks to a local storefront dev server. Saves drafts only."""
import argparse
import json
import mimetypes
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

BASE = os.environ.get('STOREFRONT_URL', 'http://localhost:3100').rstrip('/')
USER = os.environ.get('STOREFRONT_USER', 'user-b')
LOCALE = os.environ.get('STOREFRONT_LOCALE', 'uk')


def local_only(url):
    host = urllib.parse.urlparse(url).hostname or ''
    if host not in ('localhost', '127.0.0.1', '::1') and not host.endswith('.localhost'):
        sys.exit(f'Only a local dev server is allowed, not {host}')
    return url


class Client:
    def __init__(self):
        self.token = None
        self.token = self.call('POST', '/api/dev-token', {'userId': USER})['token']

    def call(self, method, path, body=None, raw=None, headers=None):
        url = local_only(path if path.startswith('http') else BASE + path)
        sent = dict(headers or {})
        if self.token:
            sent['Authorization'] = 'Bearer ' + self.token
        data = raw
        if body is not None:
            data = json.dumps(body).encode()
            sent['Content-Type'] = 'application/json'
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=data, method=method, headers=sent)) as response:
                text = response.read()
                return json.loads(text) if text else None
        except urllib.error.HTTPError as error:
            sys.exit(f'{method} {path}: {error.code} {error.read().decode()[:2000]}')
        except urllib.error.URLError as error:
            sys.exit(f'Cannot reach {BASE}: {error.reason}. Is the dev server running?')

    def site(self, name):
        found = [s for s in self.call('GET', '/api/stores')['stores'] if name in (s['id'], s['name'], s.get('subdomain'))]
        if len(found) != 1:
            sys.exit(f'{len(found)} sites match "{name}" for {USER}. Run "sites".')
        return found[0]


def tree(nodes, depth=0):
    for node in nodes or []:
        props = node.get('props', {})
        label = props.get('text') or props.get('title') or ''
        background = ' [bg]' if props.get('backgroundImage') else ''
        print(f"{'  ' * depth}{node['type']} #{props.get('id', '')} {str(label)[:50]}{background}")
        tree(props.get('children'), depth + 1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    commands.add_parser('sites')
    for name in ('tree', 'pull', 'push'):
        command = commands.add_parser(name)
        command.add_argument('site')
        command.add_argument('slug', nargs='?' if name == 'tree' else None, default='home')
        if name != 'tree':
            command.add_argument('file')
    upload = commands.add_parser('upload')
    upload.add_argument('site')
    upload.add_argument('file')
    upload.add_argument('--kind', default='picture', choices=['picture', 'logo', 'favicon', 'video'])
    upload.add_argument('--folder')
    args = parser.parse_args()
    client = Client()

    if args.command == 'sites':
        for site in client.call('GET', '/api/stores')['stores']:
            print(f"{site['id']}  {site['name']}  {site.get('subdomain', '')}")
        return

    api = f"/api/stores/{client.site(args.site)['id']}"
    if args.command == 'upload':
        with open(args.file, 'rb') as handle:
            data = handle.read()
        body = {'filename': os.path.basename(args.file), 'mimeType': mimetypes.guess_type(args.file)[0] or '', 'sizeBytes': len(data), 'kind': args.kind}
        if args.folder:
            body['folder'] = args.folder
        ticket = client.call('POST', api + '/media', body)
        client.call('PUT', ticket['uploadUrl'], raw=data, headers=ticket['headers'])
        asset = client.call('POST', f"{api}/media/{ticket['assetId']}/complete", {})['asset']
        src = asset.get('url') or asset.get('src') or '/media/' + asset['storageKey']
        print(json.dumps({'mediaId': asset['id'], 'src': src}))
        return

    page = f"{api}/pages/{args.slug}?locale={LOCALE}"
    if args.command == 'tree':
        tree(client.call('GET', page)['data']['content'])
    elif args.command == 'pull':
        with open(args.file, 'w') as handle:
            json.dump(client.call('GET', page)['data'], handle, ensure_ascii=False, indent=2)
    else:
        with open(args.file) as handle:
            data = json.load(handle)
        print('saved draft revision', client.call('PUT', page, {'data': data, 'source': 'editor'}).get('number'))


if __name__ == '__main__':
    main()
