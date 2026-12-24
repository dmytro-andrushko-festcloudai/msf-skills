#!/usr/bin/env python3
"""Matches the text styles of a captured site to the theme's text variants."""
import json
import re
import sys

HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']
# Running text larger than the body, the largest first.
TEXTS = ['body-1', 'body-2', 'body-lg']
LARGEST_TEXT = 24
CONTROLS = ['label', 'button', 'option', 'input', 'select', 'textarea']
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
    once = list({(s['tag'], s.get('value') or id(s), s['size']): s for s in samples}.values())
    plain = [s for s in once if s['tag'] not in HEADINGS]
    prose = [s for s in plain if s['tag'] not in CONTROLS] or plain or once
    usual = [s for s in prose if 14 <= round(s['size']) <= 18]
    enough = sum(s['chars'] for s in usual) * 5 >= sum(s['chars'] for s in prose)
    body = round(heaviest(usual if enough else prose, lambda s: round(s['size'])))
    body_family = family_name(heaviest(prose, lambda s: s['family']))

    def is_heading(s):
        size = round(s['size'])
        if size <= body:
            return False
        return size > LARGEST_TEXT or s['weight'] >= 600 or family_name(s['family']) != body_family

    chars = {}
    for s in once:
        chars.setdefault((is_heading(s), round(s['size'])), 0)
        chars[is_heading(s), round(s['size'])] += s['chars']

    # More sizes than styles: keep the ones that carry the most text, the largest heading always.
    def levels(heading, variants, first=0):
        found = sorted({size for h, size in chars if h == heading and size > body}, reverse=True)
        kept = found[:first] + sorted(found[first:], key=lambda size: chars[heading, size], reverse=True)
        return sorted(kept[: len(variants)], reverse=True)

    sizes = dict(zip(HEADINGS, levels(True, HEADINGS, 1)))
    text = levels(False, TEXTS)
    sizes.update(zip(TEXTS[-len(text):] if text else [], text))
    smaller = sorted({round(s['size']) for s in once if round(s['size']) < body}, reverse=True)
    sizes['body'] = body
    if smaller:
        sizes['body-sm'] = smaller[0]
    if len(smaller) > 1:
        sizes['caption'] = smaller[-1]
    types = {variant: style_of([s for s in once if is_heading(s) == (variant in HEADINGS)], size, variant in HEADINGS) for variant, size in sizes.items()}

    headings = [s for s in once if is_heading(s)]
    heading_family = family_name(heaviest(headings, lambda s: s['family'])) if headings else body_family
    fonts, dropped, used = {}, {}, {heading_family, body_family}
    for variant, size in sizes.items():
        family = family_name(heaviest([s for s in once if round(s['size']) == size and is_heading(s) == (variant in HEADINGS)], lambda s: s['family']))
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
        heading = is_heading(s)
        variant = min(sizes, key=lambda v: ((v in HEADINGS) != heading, abs(sizes[v] - size)))
        if (variant in HEADINGS) != heading:
            variant = min(sizes, key=lambda v: abs(sizes[v] - size))
        key = (family_name(s['family']), size, s['weight'], s['transform'])
        entry = styles.setdefault(key, {'family': key[0], 'size': size, 'weight': key[2], 'variant': variant, 'tags': set(), 'chars': 0, 'longest': 0, 'customCss': ''})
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
        if abs(size - types[variant]['size']) > 1:
            css.append(f"font-size: {size}px; line-height: {round(s['line'])}px;")
        previous = [size, round(s['line'])]
        for width, name in (('768', 'tablet'), ('390', 'mobile')):
            found = [round(n) for n in s.get('sizes', {}).get(width, previous)]
            if found != previous:
                css.append(f'@{name} {{ font-size: {found[0]}px; line-height: {found[1]}px; }}')
            previous = found
        # The longest text of a style speaks for it.
        if s['chars'] >= entry['longest']:
            entry['longest'] = s['chars']
            entry['customCss'] = ' '.join(css)

    return {
        'families': {'heading': heading_family, 'body': body_family},
        'fonts': fonts,
        'droppedFonts': dropped,
        'type': types,
        'styles': sorted(({**{k: v for k, v in e.items() if k != 'longest'}, 'tags': sorted(e['tags'])} for e in styles.values()), key=lambda e: -e['chars']),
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
