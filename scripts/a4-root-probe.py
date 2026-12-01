"""Independent raw evidence for the four Anastasia-engraved source sheets."""
import json
import sys
from pathlib import Path

import pdfplumber

sys.stdout.reconfigure(encoding='utf-8')
root = Path(__file__).resolve().parents[1]
out = root / 'test-results/a4-batch/anastasia'
out.mkdir(parents=True, exist_ok=True)
sources = [row for row in json.loads((root / 'test-results/a4-batch/inventory/manifest.json').read_text('utf-8'))['files']
           if any('Anastasia' in font['base'] for page in row['pages'] for font in page['fonts'])]
for source in sources:
    pages = []
    with pdfplumber.open(source['source']) as document:
        for page in document.pages:
            chars = []
            for char in page.chars:
                matrix = char.get('matrix', [1, 0, 0, 1, char['x0'], char['y0']])
                chars.append({key: char.get(key) for key in ('text', 'fontname', 'size', 'width', 'height', 'x0', 'x1', 'y0', 'y1')} |
                             {'x': matrix[4], 'y': matrix[5]})
            pages.append({'width': page.width, 'height': page.height, 'chars': chars,
                          'lines': page.lines, 'rects': page.rects, 'curves': page.curves})
    (out / (source['id'] + '-raw.json')).write_text(json.dumps({'source': source, 'pages': pages}, ensure_ascii=False, indent=2), 'utf-8')
    music = [char for char in pages[0]['chars'] if 'Anastasia' in char['fontname']]
    print(source['id'], len(music), 'music glyphs', len(pages[0]['lines']), 'lines', len(pages[0]['curves']), 'curves')
    print('symbols', sorted({char['text'] for char in music}))
    print('opening', [(char['text'], round(char['x'], 2), round(char['y'], 2)) for char in music[:55]])
