import io
import json
from pathlib import Path
import sys
import re

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'.local/a4-python'))
sys.stdout.reconfigure(encoding='utf-8')
import pymupdf
from fontTools.ttLib import TTFont
from pypdf import PdfReader

manifest=json.loads((root/'test-results/a4-batch/inventory/manifest.json').read_text('utf-8'))
result=[]
glyph_symbols={}
for source in manifest['files']:
    if not any('Anastasia' in f['base'] for p in source['pages'] for f in p['fonts']):continue
    doc=pymupdf.open(source['source'])
    reader=PdfReader(source['source'])
    font_object=next(ref.get_object() for ref in reader.pages[0]['/Resources']['/Font'].values()
                     if 'Anastasia' in str(ref.get_object().get('/BaseFont','')))
    unicode_map={}
    if '/ToUnicode' in font_object:
        for text in font_object['/ToUnicode'].get_object().get_data().decode('latin1').splitlines():
            triple=re.fullmatch(r'\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*',text)
            pair=re.fullmatch(r'\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*',text)
            if triple and triple[1]==triple[2]:
                unicode_map[int(triple[1],16)]=bytes.fromhex(triple[3]).decode('utf-16-be')
            elif pair and len(pair[2])>=4 and len(pair[2])%4==0:
                unicode_map[int(pair[1],16)]=bytes.fromhex(pair[2]).decode('utf-16-be')
    for xref,extension,kind,basefont,res,*_ in doc.get_page_fonts(0,full=True):
        if 'Anastasia' not in basefont:continue
        name,ext,typ,content=doc.extract_font(xref)
        font=TTFont(io.BytesIO(content))
        entry={'id':source['id'],'xref':xref,'font':name,'type':typ,'size':len(content),
               'cmap':font.getBestCmap(),'glyphOrder':font.getGlyphOrder(),
               'resource':doc.xref_object(xref)}
        result.append(entry)
        for index,glyph in enumerate(font.getGlyphOrder()):
            match=re.fullmatch(r'uniF([0-9A-Fa-f]{3})',glyph)
            if match and int(match[1],16) in unicode_map:
                symbol=unicode_map[int(match[1],16)]
                if index in glyph_symbols and glyph_symbols[index]!=symbol:raise ValueError('Conflicting font glyph evidence')
                glyph_symbols[index]=symbol
        print(json.dumps(entry,ensure_ascii=True)[:7000])
(root/'test-results/a4-batch/anastasia/fonts.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),'utf-8')
cid_maps={}
for entry in result:
    mapping={}
    for index,glyph in enumerate(entry['glyphOrder']):
        match=re.fullmatch(r'uniF([0-9A-Fa-f]{3})',glyph)
        if match and index in glyph_symbols:mapping[int(match[1],16)]=glyph_symbols[index]
    cid_maps[entry['id']]=mapping
(root/'test-results/a4-batch/anastasia/cid-symbols.json').write_text(json.dumps(cid_maps,ensure_ascii=False,indent=2),'utf-8')
print('INDEPENDENT CID GLYPH MAP',json.dumps(cid_maps.get('072-if-you-knew-c'),ensure_ascii=True))
