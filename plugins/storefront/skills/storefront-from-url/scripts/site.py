#!/usr/bin/env python3
"""Creates a site on a local storefront dev server and fills its theme, fonts, products and pages."""
import argparse
import difflib
import json
import mimetypes
import os
import re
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


def set_contact(client, store_id, phone, email):
    contact = {key: value for key, value in (('phone', phone), ('email', email)) if value}
    if not contact:
        sys.exit('Pass --phone, --email or both')
    client.call('PATCH', f'/api/stores/{store_id}', {'settings': {'contact': contact}})


def shared_fonts():
    """The font names every site may use, as the schema of the checkout lists them."""
    path = os.path.join(os.environ.get('STOREFRONT_REPO', '.'), 'poc/packages/block-schema/src/theme-rules.ts')
    try:
        with open(path) as handle:
            listed = re.search(r'THEME_FONTS = \[(.*?)\]', handle.read(), re.S)
    except FileNotFoundError:
        return []
    return re.findall(r"'([^']+)'", listed.group(1)) if listed else []


def site_font(family, theme, shared):
    def plain(name):
        return re.sub(r'[\W_]', '', name).casefold()

    named = {plain(name): name for name in shared}
    named.update({plain(font['name']): 'own:' + font['id'] for font in theme.get('ownFonts', [])})
    return named.get(plain(family))


def font_choice(family, theme, families, shared):
    if family == families['body']:
        return theme['fonts']['body']
    if family == families['heading']:
        return theme['fonts']['heading']
    return site_font(family, theme, shared)


def merged_theme(current, matched, wanted, shared=()):
    """The server takes only a whole theme, so the changes are laid over the stored one."""
    theme = json.loads(json.dumps(current))
    theme.setdefault('fonts', {'heading': 'Inter', 'body': 'Inter'})
    for name, value in wanted.get('colors', {}).items():
        theme['colors'][name] = {'source': value}
    theme['neutrals'].update(wanted.get('neutrals', {}))
    theme['fonts'].update({place: site_font(family, theme, shared) or family for place, family in wanted.get('fonts', {}).items()})
    if matched:
        theme['type'] = json.loads(json.dumps(matched['type']))
        for variant, family in matched.get('fonts', {}).items():
            choice = font_choice(family, theme, matched['families'], shared)
            if choice:
                theme['type'][variant]['font'] = choice
            else:
                print(f'{variant}: the site has no font "{family}", it keeps the one of the site', file=sys.stderr)
    return theme


SHOWN = 5


def similar(found, wanted):
    """The few names closest to what was typed: a part of a name, a typo or another case."""
    typed = wanted.strip().casefold()

    def score(item):
        name = item['name'].casefold()
        words = max(difflib.SequenceMatcher(None, typed, word).ratio() for word in name.split() or [''])
        return (typed in name) + max(difflib.SequenceMatcher(None, typed, name).ratio(), words)

    ranked = sorted(((score(item), item) for item in found), key=lambda pair: -pair[0])
    return [item for points, item in ranked if points >= 0.6][:SHOWN]


def chosen(found, wanted, kind):
    by_id = [item for item in found if item['id'] == wanted]
    matches = by_id or [item for item in found if item['name'].strip().casefold() == wanted.strip().casefold()]
    if len(matches) == 1:
        return matches[0]['id']
    if matches:
        sys.exit(f'{len(matches)} of the {kind}s are called "{wanted}". Pass the id of one: {", ".join(item["id"] for item in matches)}')
    close = ', '.join(item['name'] for item in similar(found, wanted))
    sys.exit(f'No {kind} "{wanted}". ' + (f'Similar: {close}' if close else 'Nothing similar was found'))


def described(item):
    return f"{item['name']}  ({item['productCount']} items)" if 'productCount' in item else item['name']


def show(found, wanted):
    """Only what is close to the typed name, never the whole list: there can be hundreds."""
    close = similar(found, wanted) if wanted.strip() else []
    for item in close:
        print(described(item))
    if not close:
        print('Nothing similar was found', file=sys.stderr)


def category_lines(categories, products):
    """The address of each category and the first of what is in it, to choose by the products and not by the name."""
    lines = []
    for category in categories:
        names = [p['name'] for p in products if category['id'] in p.get('categoryIds', [])]
        count = f"{len(names)} product{'' if len(names) == 1 else 's'}"
        listed = ', '.join(names[:SHOWN]) + (', …' if len(names) > SHOWN else '')
        line = f"/categories/{category['slug']}  {category['name']}  ({count})"
        lines.append(f'{line}: {listed}' if names else line)
    return lines


def create(client, name, subdomain, workgroup, collection):
    if bool(workgroup) != bool(collection):
        sys.exit('A product collection needs both --workgroup and --collection')
    body = {'name': name, 'subdomain': subdomain, 'templateId': 'tpl-shop', 'shopEnabled': True}
    if workgroup:
        body['workgroupId'] = chosen(client.call('GET', '/api/workgroups')['workgroups'], workgroup, 'workgroup')
        collections = client.call('GET', f"/api/workgroups/{body['workgroupId']}/collections")['collections']
        body['collectionId'] = chosen(collections, collection, 'product collection')
    job = client.call('POST', '/api/provision', body)
    seeded = job.get('seededProducts')
    while job['status'] in ('pending', 'running'):
        time.sleep(1)
        job = client.call('GET', f"/api/jobs/{job['id']}")
        job = job.get('job', job)
    if job['status'] != 'done':
        sys.exit(json.dumps(job, ensure_ascii=False))
    return {**job, 'seededProducts': seeded} if seeded else job


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    new = commands.add_parser('create')
    new.add_argument('name')
    new.add_argument('subdomain')
    new.add_argument('--workgroup', help='name or id')
    new.add_argument('--collection', help='name or id of a product collection of the workgroup')
    searched = commands.add_parser('workgroups')
    searched.add_argument('wanted', help='what the person typed')
    listed = commands.add_parser('collections')
    listed.add_argument('workgroup', help='name or id')
    listed.add_argument('wanted', help='what the person typed')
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
    contact = commands.add_parser('contact')
    contact.add_argument('site')
    contact.add_argument('--phone')
    contact.add_argument('--email')
    products = commands.add_parser('products')
    products.add_argument('site')
    products.add_argument('file', help='[{"title", "price", "compareAt"?, "description"?, "sku"?, "picture"?: path}]')
    categories = commands.add_parser('categories')
    categories.add_argument('site')
    page = commands.add_parser('page')
    page.add_argument('site')
    page.add_argument('slug')
    page.add_argument('title')
    args = parser.parse_args()
    client = Client()

    if args.command == 'create':
        job = create(client, args.name, args.subdomain, args.workgroup, args.collection)
        print(job['storeId'])
        if 'seededProducts' in job:
            print('products from the collection:', job['seededProducts']['products'], file=sys.stderr)
        return
    if args.command == 'workgroups':
        show(client.call('GET', '/api/workgroups')['workgroups'], args.wanted)
        return
    if args.command == 'collections':
        workgroup = chosen(client.call('GET', '/api/workgroups')['workgroups'], args.workgroup, 'workgroup')
        show(client.call('GET', f'/api/workgroups/{workgroup}/collections')['collections'], args.wanted)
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
        client.call('PATCH', api, {'theme': merged_theme(store['theme'], matched, wanted, shared_fonts())})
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
    elif args.command == 'categories':
        found = client.call('GET', api + '/categories')['categories']
        for line in category_lines(found, client.call('GET', api + '/products')['products']):
            print(line)
        if not found:
            print('The site has no categories', file=sys.stderr)
    elif args.command == 'contact':
        set_contact(client, store['id'], args.phone, args.email)
        print('contact saved')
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
