#!/usr/bin/env python3
"""Names every link of a site's drafts that leads to an address the site does not answer."""
import argparse
import sys

from storefront import LOCALE, Client

# Pages of the site whose own address answers 404: two need something after them, one needs an order, one is the 404 page.
NO_ADDRESS = {'404', 'product', 'category', 'order'}


def blocks(nodes):
    for node in nodes or []:
        yield node
        yield from blocks(node.get('props', {}).get('children'))


def addresses(value):
    """The addresses a block writes itself: the children are other blocks."""
    if isinstance(value, dict):
        for key, inner in value.items():
            if key == 'href' and isinstance(inner, str):
                yield inner
            elif key != 'children':
                yield from addresses(inner)
    elif isinstance(value, list):
        for inner in value:
            yield from addresses(inner)


def written(node):
    props = node.get('props', {})
    yield from addresses(props)
    if node['type'] == 'CategoryTiles':
        yield from (f'/categories/{slug}' for slug in props.get('categories') or [])
    if node['type'] == 'ProductList' and props.get('category') not in (None, 'all', 'current'):
        yield f"/categories/{props['category']}"


def answers(href, pages, categories, products, locales):
    if not href.startswith('/'):
        return True
    parts = [part for part in href.split('#')[0].split('?')[0].split('/') if part]
    if parts and parts[0] in locales:
        parts = parts[1:]
    if not parts:
        return True
    if len(parts) == 1:
        return parts[0] in pages - NO_ADDRESS
    known = {'categories': categories, 'products': products}
    return len(parts) == 2 and parts[1] in known.get(parts[0], ())


def check(client, store_id, locales=()):
    """Every broken link as (page, block, address); a block shared by pages, as in the header, is named once."""
    api = f'/api/stores/{store_id}'
    pages = {page['slug'] for page in client.call('GET', api + '/pages')['pages']}
    categories = {category['slug'] for category in client.call('GET', api + '/categories')['categories']}
    products = {product['id'] for product in client.call('GET', api + '/products')['products']}
    found, seen = [], set()
    for slug in sorted(pages, key=lambda name: (name != 'home', name)):
        content = client.call('GET', f'{api}/pages/{slug}?locale={LOCALE}')['data']['content']
        for node in blocks(content):
            for href in written(node):
                key = (node['props'].get('id', ''), href)
                if key not in seen and not answers(href, pages, categories, products, {LOCALE, *locales}):
                    seen.add(key)
                    found.append((slug, *key))
    return found


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('site')
    args = parser.parse_args()
    client = Client()
    store = client.site(args.site)
    found = check(client, store['id'], store.get('locales') or ())
    for page, block, href in found:
        print(f'{page}  #{block}  {href}')
    if found:
        sys.exit(f'{len(found)} links lead nowhere')
    print('every link leads to an address of the site')


if __name__ == '__main__':
    main()
