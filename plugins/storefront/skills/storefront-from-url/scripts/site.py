#!/usr/bin/env python3
"""Creates a site on a local storefront dev server and fills its theme, fonts, products and pages."""
import argparse
import json
import mimetypes
import os
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'storefront-page-json', 'scripts'))
from storefront import LOCALE, Client  # noqa: E402

FONT_TYPES = {'.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf'}


def upload(client, store_id, path, kind, folder=None):
    api = f'/api/stores/{store_id}'
    with open(path, 'rb') as handle:
        data = handle.read()
    mime = FONT_TYPES.get(os.path.splitext(path)[1].lower()) or mimetypes.guess_type(path)[0] or ''
    body = {'filename': os.path.basename(path), 'mimeType': mime, 'sizeBytes': len(data), 'kind': kind}
    if folder:
        body['folder'] = folder
    ticket = client.call('POST', api + '/media', body)
    client.call('PUT', ticket['uploadUrl'], raw=data, headers=ticket['headers'])
    asset = client.call('POST', f"{api}/media/{ticket['assetId']}/complete", {})['asset']
    return {'mediaId': asset['id'], 'src': asset.get('url') or asset.get('src') or '/media/' + asset['storageKey']}


def set_branding(client, store_id, logo, favicon, alt):
    """The header, the footer and the browser tab take both from the site settings, not from blocks."""
    branding = {}
    with tempfile.TemporaryDirectory() as scratch:
        if favicon:
            kind = os.path.splitext(favicon)[1].lower()
            if kind == '.svg':
                sys.exit('A favicon must be a PNG: render the SVG to a PNG first, or take the PNG icon of the reference')
            if kind != '.png':
                png = os.path.join(scratch, 'favicon.png')
                subprocess.run(['sips', '-s', 'format', 'png', favicon, '--out', png], check=True, capture_output=True)
                favicon = png
        if logo:
            branding['logo'] = upload(client, store_id, logo, 'logo')
            if alt:
                branding['logo']['alt'] = alt
        if favicon:
            branding['favicon'] = upload(client, store_id, favicon, 'favicon')
    client.call('PATCH', f'/api/stores/{store_id}', {'settings': {'branding': branding}})


def merged_theme(current, matched, wanted):
    """The server takes only a whole theme, so the changes are laid over the stored one."""
    theme = json.loads(json.dumps(current))
    theme.setdefault('fonts', {'heading': 'Inter', 'body': 'Inter'})
    for name, value in wanted.get('colors', {}).items():
        theme['colors'][name] = {'source': value}
    theme['neutrals'].update(wanted.get('neutrals', {}))
    theme['fonts'].update(wanted.get('fonts', {}))
    if matched:
        theme['type'] = matched['type']
    return theme


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    create = commands.add_parser('create')
    create.add_argument('name')
    create.add_argument('subdomain')
    theme = commands.add_parser('theme')
    theme.add_argument('site')
    theme.add_argument('file', help='{"colors": {}, "neutrals": {}, "fonts": {}}')
    theme.add_argument('--typography', help='output of typography.py')
    font = commands.add_parser('font')
    font.add_argument('site')
    font.add_argument('regular')
    font.add_argument('bold', nargs='?')
    font.add_argument('--name', required=True)
    font.add_argument('--use', required=True, choices=['heading', 'body', 'both'])
    font.add_argument('--rights-confirmed', action='store_true')
    branding = commands.add_parser('branding')
    branding.add_argument('site')
    branding.add_argument('--logo')
    branding.add_argument('--favicon')
    branding.add_argument('--alt', help='what the logo says')
    products = commands.add_parser('products')
    products.add_argument('site')
    products.add_argument('file', help='[{"title", "price", "compareAt"?, "description"?, "sku"?, "picture"?: path}]')
    page = commands.add_parser('page')
    page.add_argument('site')
    page.add_argument('slug')
    page.add_argument('title')
    args = parser.parse_args()
    client = Client()

    if args.command == 'create':
        job = client.call('POST', '/api/provision', {'name': args.name, 'subdomain': args.subdomain, 'templateId': 'tpl-shop', 'shopEnabled': True})
        while job['status'] in ('pending', 'running'):
            time.sleep(1)
            job = client.call('GET', f"/api/jobs/{job['id']}")
            job = job.get('job', job)
        if job['status'] != 'done':
            sys.exit(json.dumps(job, ensure_ascii=False))
        print(job['storeId'])
        return

    store = client.site(args.site)
    api = f"/api/stores/{store['id']}"

    if args.command == 'theme':
        with open(args.file) as handle:
            wanted = json.load(handle)
        matched = None
        if args.typography:
            with open(args.typography) as handle:
                matched = json.load(handle)
        client.call('PATCH', api, {'theme': merged_theme(store['theme'], matched, wanted)})
        print('theme saved')
    elif args.command == 'font':
        if not args.rights_confirmed:
            sys.exit('Ask the person whether they may use this font, then pass --rights-confirmed')
        entry = {'id': ''.join(c for c in args.name.lower() if c.isascii() and c.isalnum())[:32], 'name': args.name,
                 'rightsConfirmedAt': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}
        for prefix, path in (('', args.regular), ('bold', args.bold)):
            if path:
                saved = upload(client, store['id'], path, 'font')
                entry['boldMediaId' if prefix else 'mediaId'] = saved['mediaId']
                entry['boldSrc' if prefix else 'src'] = saved['src']
        current = store['theme']
        current['ownFonts'] = [f for f in current.get('ownFonts', []) if f['id'] != entry['id']] + [entry]
        for place in ('heading', 'body'):
            if args.use in (place, 'both'):
                current['fonts'][place] = 'own:' + entry['id']
        client.call('PATCH', api, {'theme': current})
        print('font saved', entry['id'])
    elif args.command == 'branding':
        if not args.logo and not args.favicon:
            sys.exit('Pass --logo, --favicon or both')
        set_branding(client, store['id'], args.logo, args.favicon, args.alt)
        print('branding saved')
    elif args.command == 'products':
        with open(args.file) as handle:
            wanted = json.load(handle)
        have = {p['name'] for p in client.call('GET', api + '/products')['products']}
        base = os.path.dirname(os.path.abspath(args.file))
        for product in wanted:
            if product['title'] in have:
                continue
            picture = product.pop('picture', None)
            if picture:
                product['imageUrl'] = upload(client, store['id'], os.path.join(base, picture), 'picture', 'Products')['src']
            client.call('POST', api + '/products', product)
            print(product['title'])
    else:
        if args.slug not in [p['slug'] for p in client.call('GET', api + '/pages')['pages']]:
            client.call('POST', api + '/pages', {'slug': args.slug, 'title': args.title, 'locale': LOCALE})
        print('page ready', args.slug)


if __name__ == '__main__':
    main()
