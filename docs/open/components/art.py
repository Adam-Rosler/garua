"""Check the art index offline or rebuild it from production credit records (Python 3.9+)."""

import argparse
import json
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
CREDITS = HERE.parents[1] / 'credits'
ASSET = re.compile(r'https://(ambientcg|polyhaven)\.com/(?:a/|view\?id=)([\w.-]+)')
SECTIONS = {
    'textures': 'World surfaces and decals',
    'props_ph': 'Props and picture library',
    'props_custom': 'Custom props and exhibition panels',
    'landmarks': 'Landmark materials',
    'veg': 'Vegetation',
    'vehicles_heavy': 'Vehicle materials',
    'destruct': 'Broken masonry and debris',
    'game': 'Chess pieces',
}


def entries(group):
    for row in json.loads((CREDITS / f'{group}.json').read_text(encoding='utf-8')):
        url, use = row['url'], row['use']
        if 'not shipped' in use or row['license'] != 'CC0-1.0':
            continue
        if url == 'https://www.wikidata.org/wiki/Wikidata:Licensing':
            continue  # The star list has its own source and column descriptions.
        match = ASSET.fullmatch(url)
        if not match:
            raise ValueError(f'Review the new source in {group}: {url}')
        provider, slug = match.groups()
        name = row['name']
        author = row['author'].removesuffix(' / Poly Haven')
        if provider == 'ambientcg':
            author, name = 'Lennart Demes', slug
        if group in ('textures', 'props_ph', 'props_custom', 'landmarks', 'veg', 'game'):
            use = use.split(': ', 1)[-1]
        use = use.replace('; ', ' · ').replace('): ', '), ').replace('*', r'\*')
        if 'photographs and paintings of the picture library' in use:
            use = 'Picture library, cropped panorama'
        if any(c in name + author + use for c in '|\n\r'):
            raise ValueError(f'Check table formatting for {slug}')
        yield (provider, slug), f'| [{name}]({url}) | {author} | {use} |'


def index():
    groups = {g: sorted(entries(g)) for g in SECTIONS}
    assets = {key for rows in groups.values() for key, _ in rows}
    ph = sum(provider == 'polyhaven' for provider, _ in assets)
    intro = f"""# Art sources

GARÚA uses {ph} assets from [Poly Haven](https://polyhaven.com/license) and {len(assets) - ph} from [ambientCG](https://docs.ambientcg.com/license/). The source downloads are available under [CC0 1.0](CC0-1.0.txt). These credits thank the creators and help you locate the originals.

The tables group the materials, models and panoramas by their use in the game. A source may appear in several groups. Search for a game identifier or open an asset name to see the source page. Test lighting and preview images are omitted. For artwork made from multiple sources, see the [graphics guide](../GRAPHICS.md), [font notices](FONTS.md) and [map data](../DATA.md).

To check this list offline, run `python3 docs/open/components/art.py --check` at the repository root. If you have installed the game assets, the check also compares the Poly Haven prop list with the model manifest."""
    parts = [intro]
    for group, title in SECTIONS.items():
        parts.append(f'\n## {title}\n\n| Source asset | Creator | Use in GARÚA |\n| --- | --- | --- |')
        parts.extend(line for _, line in groups[group])
    return '\n'.join(parts) + '\n'


def check(text):
    groups = {title: set() for title in SECTIONS.values()}
    section = None
    for n, line in enumerate(text.splitlines(), 1):
        if line.startswith('## '):
            section = line[3:]
        if not line.startswith('| ') or line.startswith(('| Source asset ', '| --- ')):
            continue
        row = re.fullmatch(r'\| \[[^|]+\]\(([^)]+)\) \| ([^|]+) \| ([^|]+) \|', line)
        asset = row and ASSET.fullmatch(row[1])
        if not asset or section not in groups or asset.groups() in groups[section]:
            raise ValueError(f'Invalid or duplicate credit on line {n}')
        groups[section].add(asset.groups())
    if not all(groups.values()):
        raise ValueError('Missing credit section')
    assets = set().union(*groups.values())
    ph = sum(provider == 'polyhaven' for provider, _ in assets)
    if f'uses {ph} assets from' not in text or f'and {len(assets) - ph} from' not in text:
        raise ValueError('Source counts have changed')
    print(f'Checked {len(assets)} distinct source assets')
    manifest = HERE.parents[2] / 'public/models/props_ph/manifest.json'
    if manifest.is_file():
        models = json.loads(manifest.read_text(encoding='utf-8'))
        used = {k for m in models for k in m.get('assets', [m['asset']])} - {'original'}
        listed = {k for provider, k in groups[SECTIONS['props_ph']] if provider == 'polyhaven'}
        if used - listed:
            raise ValueError(f'Missing model credits: {sorted(used - listed)}')
        print(f'Checked {len(used)} source models against the installed manifest')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--check', action='store_true', help='check the index (default)')
    mode.add_argument('--generate', action='store_true', help='rebuild from docs/credits/*.json')
    target = HERE / 'ART.md'
    generate = parser.parse_args().generate
    records = all((CREDITS / f'{group}.json').is_file() for group in SECTIONS)
    if generate and not records:
        raise SystemExit('Generation needs the production credit records. Use --check for an offline audit.')
    text = index() if generate else target.read_text(encoding='utf-8')
    check(text)
    if generate:
        target.write_text(text, encoding='utf-8')
    elif records and text != index():
        raise SystemExit('ART.md differs from the credits. Review and rerun with --generate.')
