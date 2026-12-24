#!/usr/bin/env python3
"""Matches the text styles of a captured site to the theme's text variants."""
import json
import re
import sys

HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']
# MAX_SITE_FONTS of block-schema.
MOST_FONTS = 4
# Size and weight a variant has when the theme says nothing (TYPE_DEFAULTS of block-schema).
WEIGHT = {'h1': 700, 'h2': 700, 'h3': 600, 'h4': 600, 'h5': 600, 'h6': 600}


def family_name(stack):
    first = stack.split(',')[0].strip().strip('"\'')
    hashed = re.match(r'^__(.+?)(?:_Fallback)?_[0-9a-f]+$', first)
    return hashed.group(1).replace('_', ' ') if hashed else first


def heaviest(samples, key):
    totals = {}
    for s in samples:
        totals[key(s)] = totals.get(key(s), 0) + s['chars']
    return max(totals, key=totals.get) if totals else None


def style_of(samples, size, heading):
    same = [s for s in samples if round(s['size']) == size]
    low, high = (16, 96) if heading else (12, 32)
    clamped = min(max(size, low), high)
    line = round(heaviest(same, lambda s: s['line']) or clamped * 1.5)
    if size < low:
        line = round(clamped * 1.5)
    elif size > high:
        line = round(line * clamped / size)
    return {'size': clamped, 'line': min(max(line, clamped), clamped * 2)}


def match(samples):
    samples = [s for s in samples if s['chars'] > 0]
    if not samples:
        raise ValueError('No text was captured')
    plain = [s for s in samples if s['tag'] not in HEADINGS]
    body = round(heaviest(plain or samples, lambda s: round(s['size'])))
    large = sorted({round(s['size']) for s in samples if round(s['size']) >= body + 3 or (s['tag'] in HEADINGS and round(s['size']) > body)}, reverse=True)
    smaller = sorted({round(s['size']) for s in samples if round(s['size']) < body}, reverse=True)

    # More sizes than levels: keep the ones that carry the most text, the largest always.
    if len(large) > len(HEADINGS):
        chars = {size: sum(s['chars'] for s in samples if round(s['size']) == size) for size in large}
        kept = [large[0]] + sorted(large[1:], key=chars.get, reverse=True)[: len(HEADINGS) - 1]
        large = sorted(kept, reverse=True)

    sizes = dict(zip(HEADINGS, large))
    sizes['body'] = body
    if smaller:
        sizes['body-sm'] = smaller[0]
    if len(smaller) > 1:
        sizes['caption'] = smaller[-1]
    types = {variant: style_of(samples, size, variant in HEADINGS) for variant, size in sizes.items()}

    headings = [s for s in samples if round(s['size']) > body]
    body_family = family_name(heaviest(plain or samples, lambda s: s['family']))
    heading_family = family_name(heaviest(headings, lambda s: s['family'])) if headings else body_family
    fonts, dropped, used = {}, {}, {heading_family, body_family}
    for variant, size in sizes.items():
        family = family_name(heaviest([s for s in samples if round(s['size']) == size], lambda s: s['family']))
        if family == (heading_family if variant in HEADINGS else body_family):
            continue
        if family not in used and len(used) == MOST_FONTS:
            dropped[variant] = family
            continue
        used.add(family)
        fonts[variant] = family
    slots = {**{family: variant for variant, family in reversed(fonts.items())}, heading_family: 'heading', body_family: 'body'}

    styles = {}
    for s in samples:
        size = round(s['size'])
        variant = min(sizes, key=lambda v: (abs(sizes[v] - size), (v in HEADINGS) != (size > body)))
        key = (family_name(s['family']), size, s['weight'], s['transform'])
        entry = styles.setdefault(key, {'family': key[0], 'size': size, 'weight': key[2], 'variant': variant, 'tags': set(), 'chars': 0, 'customCss': ''})
        entry['tags'].add(s['tag'])
        entry['chars'] += s['chars']
        css = []
        own = fonts.get(variant, heading_family if variant in HEADINGS else body_family)
        if key[0] != own and key[0] in slots:
            css.append(f'font-family: var(--font-{slots[key[0]]});')
        if s['weight'] != WEIGHT.get(variant, 400):
            css.append(f"font-weight: {s['weight']};")
        if s['transform'] != 'none':
            css.append(f"text-transform: {s['transform']};")
        if s.get('spacing'):
            css.append(f"letter-spacing: {s['spacing']}px;")
        entry['customCss'] = ' '.join(css)

    return {
        'families': {'heading': heading_family, 'body': body_family},
        'fonts': fonts,
        'droppedFonts': dropped,
        'type': types,
        'styles': sorted(({**e, 'tags': sorted(e['tags'])} for e in styles.values()), key=lambda e: -e['chars']),
    }


if __name__ == '__main__':
    captured = []
    for path in sys.argv[1:-1]:
        with open(path) as handle:
            captured += json.load(handle)['text']
    result = match(captured)
    with open(sys.argv[-1], 'w') as handle:
        json.dump(result, handle, ensure_ascii=False, indent=2)
    print(json.dumps({name: result[name] for name in ('families', 'fonts', 'droppedFonts', 'type')}, ensure_ascii=False))
