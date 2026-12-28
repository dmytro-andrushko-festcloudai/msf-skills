"""Building blocks for the script that writes the pages of a copied site.

Import it from that script: sys.path.insert(0, <this folder>); import build
"""
import json
import mimetypes
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'storefront-page-json', 'scripts'))
import storefront  # noqa: E402

ZONES = ('site-header', 'site-footer')


def block(type_, id_, **props):
    """A prop given as None is left out."""
    return {'type': type_, 'props': {'id': id_, **{k: v for k, v in props.items() if v is not None}}}


def text(id_, value, variant='body', **props):
    props.setdefault('widthMode', 'fill')
    return block('Text', id_, text=value, variant=variant, **props)


def title(id_, value, variant='h2', tablet=(64, 64), mobile=(48, 52), **props):
    """A heading with its sizes (size, line) on the smaller screens, which the theme gets wrong for large ones."""
    props.setdefault('tag', 'h2')
    props.setdefault('weight', 'regular')
    css = (f'@tablet {{ font-size: {tablet[0]}px; line-height: {tablet[1]}px; }} '
           f'@mobile {{ font-size: {mobile[0]}px; line-height: {mobile[1]}px; }}')
    props['customCss'] = f"{props.get('customCss', '')} {css}".strip()
    return text(id_, value, variant, **props)


def stack(id_, children, **props):
    return block('Stack', id_, children=children, **props)


def section(id_, name, children, **props):
    props.setdefault('padding', '80px 24px')
    props.setdefault('gap', '32px')
    return block('Section', id_, displayName=name, children=children, **{'as': 'section'}, **props)


def column(id_, children, width=1200, **props):
    """The centred content column of a section."""
    props.setdefault('gap', '32px')
    return stack(id_, children, widthMode='fixed', width='100%', maxWidth=f'{width}px', margin='0 auto', **props)


def image(id_, media, alt='', **props):
    """`media` is what `upload_all` returned for the file."""
    props.setdefault('widthMode', 'fill')
    props.setdefault('customCss', 'height: auto;')
    return block('Image', id_, src=media['src'], mediaId=media['mediaId'], alt=alt, **props)


def picture_link(id_, media, href, alt, width, height, **props):
    """A small picture of the header or the footer that opens an address: a social network, a partner, a search sign."""
    click = {'kind': 'link', 'href': href, **({'newTab': True} if href.startswith('http') else {})}
    return block('Image', id_, src=media['src'], mediaId=media['mediaId'], alt=alt, fit='contain', widthMode='fixed', width=f'{width}px',
                 heightMode='fixed', height=f'{height}px', onClick=click, **props)


def link(href):
    return {'kind': 'link', 'href': href}


def button(id_, value, variant='primary', **props):
    props.setdefault('size', 'lg')
    return block('Button', id_, text=value, variant=variant, **props)


def accordion(id_, pairs, **item):
    """Questions and answers; `item` goes on every AccordionItem."""
    return block('Accordion', id_, widthMode='fill', children=[
        block('AccordionItem', f'{id_}-{n}', text=question, children=[text(f'{id_}-{n}-a', answer)], **item)
        for n, (question, answer) in enumerate(pairs, 1)])


def find(nodes, id_):
    for node in nodes:
        if node['props']['id'] == id_:
            return node
        found = find(node['props'].get('children') or [], id_)
        if found:
            return found


def finish(nodes):
    """Applies what a push accepts but a browser shows wrong. Changes the blocks in place and returns them."""
    seen = set()

    def walk(node, stacks):
        type_, props = node['type'], node['props']
        if props['id'] in seen:
            raise ValueError(f"The id {props['id']} is used twice")
        seen.add(props['id'])
        if type_ in ('Grid', 'Carousel'):
            props.setdefault('widthMode', 'fixed')
            props.setdefault('width', '100%')
        if type_ == 'Carousel' and 'min-width' not in props.get('customCss', ''):
            props['customCss'] = f"min-width: 0; {props.get('customCss', '')}".strip()
        if type_ == 'ProductList' and props.get('layout') == 'carousel' and stacks > 1:
            raise ValueError(f"{props['id']}: a carousel of products inside two stacks stretches the phone screen. Put it and its title straight in the section")
        for child in props.get('children') or []:
            walk(child, stacks + (type_ in ('Stack', 'Section')))

    for node in nodes:
        walk(node, 0)
    return nodes


def pull(client, site_id, slug):
    return client.call('GET', f'/api/stores/{site_id}/pages/{slug}?locale={storefront.LOCALE}')['data']


def put(client, site_id, slug, body, title=None):
    """Saves `body` as the draft of the page, between the header and the footer it has now."""
    data = pull(client, site_id, slug)
    zones = {n['props']['id']: n for n in data['content'] if n['props']['id'] in ZONES}
    data['content'] = [zones[z] for z in ZONES[:1] if z in zones] + finish(body) + [zones[z] for z in ZONES[1:] if z in zones]
    if title:
        data['root']['props']['title'] = title
    return client.call('PUT', f'/api/stores/{site_id}/pages/{slug}?locale={storefront.LOCALE}', {'data': data, 'source': 'editor'})


def edit_zones(client, site_id, change, slug='home'):
    """Calls change(header, footer) with the props of the shared zones, to rearrange their children, and saves the draft."""
    data = pull(client, site_id, slug)
    zones = {n['props']['id']: n for n in data['content'] if n['props']['id'] in ZONES}
    change(*(zones[z]['props'] for z in ZONES))
    finish(list(zones.values()))
    return client.call('PUT', f'/api/stores/{site_id}/pages/{slug}?locale={storefront.LOCALE}', {'data': data, 'source': 'editor'})


def site(name):
    """A signed-in client of the local dev server and the id of the site."""
    client = storefront.Client()
    return client, client.site(name)['id']


def upload_all(client, site_id, folder, logo=(), at_once=4):
    """Uploads every picture of a folder; returns {file name without extension: {mediaId, src}}."""
    api = f'/api/stores/{site_id}'

    def upload(name):
        with open(os.path.join(folder, name), 'rb') as handle:
            data = handle.read()
        key = os.path.splitext(name)[0]
        ticket = client.call('POST', api + '/media', {'filename': name, 'mimeType': mimetypes.guess_type(name)[0] or '', 'sizeBytes': len(data), 'kind': 'logo' if key in logo else 'picture'})
        client.call('PUT', ticket['uploadUrl'], raw=data, headers=ticket['headers'])
        asset = client.call('POST', f"{api}/media/{ticket['assetId']}/complete", {})['asset']
        return key, {'mediaId': asset['id'], 'src': asset.get('url') or asset.get('src') or '/media/' + asset['storageKey']}

    names = sorted(n for n in os.listdir(folder) if (mimetypes.guess_type(n)[0] or '').startswith('image/'))
    with ThreadPoolExecutor(at_once) as workers:
        return dict(workers.map(upload, names))


def payload(path):
    """The data a Next.js page sends beside its markup: texts of closed accordions, hidden slides, options of a select."""
    with open(path, encoding='utf-8') as handle:
        page = handle.read()
    parts = re.findall(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)</script>', page, re.S)
    return ''.join(json.loads(f'"{part}"') for part in parts)


if __name__ == '__main__':
    if len(sys.argv) != 3 or sys.argv[1] != 'payload':
        sys.exit('Usage: build.py payload <page.html>')
    print(payload(sys.argv[2]))
