"""Record the completed manual visual review of final sources 89..132.

Contacts and the listed detail pages were actually opened before this record.
This records visual layout, not an independent re-transcription of every note.
"""
from pathlib import Path
import json,hashlib,datetime
from pypdf import PdfReader

ROOT=Path(__file__).resolve().parents[1]
BATCH=ROOT/'test-results/a4-batch'
export_path=BATCH/'final-016/manifest.json'
render_path=BATCH/'final-016-renders/manifest.json'
export=json.loads(export_path.read_text(encoding='utf-8-sig'))
renders=json.loads(render_path.read_text(encoding='utf-8-sig'))
assert len(export['sources'])==132

DETAILS={93:[3],96:[3],105:[5],113:[4,8],119:[5,6]}
FIXED_LABELS={93,94,96,101,125,128,130}
independent=BATCH/'qa-016-089-132'
sources=[]
for index in range(89,133):
    entry=export['sources'][index-1]
    source=entry['source'];rid=source['id']
    variants=[r for r in renders if r['source']['id']==rid]
    assert variants,source['name']
    evidence=[];pdfs=[];page_total=0
    for variant in variants:
        pdf=Path(variant['pdf']);page_count=len(PdfReader(pdf).pages)
        assert page_count==variant['pages']==len(variant['images'])
        page_total+=page_count
        for contact in variant['contacts']:
            assert Path(contact).exists();evidence.append(contact)
        for page in DETAILS.get(index,[]):
            if page<=page_count:evidence.append(variant['images'][page-1])
        digest=hashlib.sha256(pdf.read_bytes()).hexdigest()
        matching=[p for p in entry['parts'] if p.get('files',{}).get('pdf')==pdf.name]
        assert len(matching)==1,(source['name'],pdf.name)
        assert matching[0]['hashes']['pdf']==digest,source['name']
        assert matching[0]['render']['rowsFit'] is True
        pdfs.append({'file':str(pdf),'sha256':digest,'pages':page_count,'part':variant['part'],
                     'contacts':variant['contacts'],'renderedPages':variant['images']})
    checks=[
      'All rendered pages inspected through their per-source contact sheet(s).',
      'Primary/secondary beams, TAB stems/fret digits and rests remain visible and inside their systems.',
      'Visible repeat brackets, ending labels and navigation marks do not collide with notation.',
      'Titles, metadata, annotations and footers do not clip the printable page.',
    ]
    resolved=[]
    if index in FIXED_LABELS:
        checks.append('Latest label-fixed render inspected: equal duplicate annotation removed; ending bracket text retained.')
        resolved.append('Redundant text equal to endingText removed by parent; final render rechecked.')
    if index==113:
        evidence.extend([
          str(independent/'plenty-p04-final.png'),str(independent/'plenty-p08-final.png'),
          str(independent/'plenty-p08-header-crop.png'),str(independent/'plenty-p08-pdfium.png'),
          str(BATCH/'inventory/sources/113-that-s-a-plenty-c/page-01.png'),
          str(BATCH/'inventory/sources/113-that-s-a-plenty-c/page-02.png'),
        ])
        checks.extend([
          'Latest plenty-fixed contacts inspected after the five equal sectionName values were removed.',
          'Original two-page source checked: A), B), C), D), E) each appear once as rehearsal labels.',
          'Measure44 retains boxed D, its D chord and the complete non-playing cue; guide notes remain visually dimmed.',
          'Measure88 retains boxed E, repeat start and the following first/second ending sequence.',
          'Page8 header and footer confirmed by independent Poppler1500 raster, header crop and PDFium render.',
        ])
        resolved.append('Duplicate rehearsal-letter names A–E removed by parent; boxed letters and chords preserved and rechecked.')
    if index==119:
        evidence.append(str(independent/'weary-p05-independent.png'))
        checks.extend([
          'Dense three-note stacks and source beams on pages5–6 inspected at full size.',
          'The expanded rest span and following restart remain visible in the full contact sequence.',
          'Page5 heading/metadata confirmed in an independent 1500px raster of the actual PDF.',
        ])
    for path in evidence:assert Path(path).exists(),path
    sources.append({'index':index,'id':rid,'name':source['name'],'pages':page_total,
                    'status':'passed','issues':[],'evidence':evidence,'checks':checks,
                    'resolvedFindings':resolved,'pdfs':pdfs})

result={
 'kind':'guitarist-companion-pdf-visual-layout-review','softwareVersion':'0.1.16',
 'reviewedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
 'scope':'All final PDF pages from sources89–132 inspected via all per-source contacts; seven detail pages additionally inspected, including independent high-resolution raster and second-renderer evidence. Visual layout review only: source-pitch/rhythm and playback validation are recorded separately.',
 'exportManifest':str(export_path),'renderManifest':str(render_path),
 'exportManifestSha256':hashlib.sha256(export_path.read_bytes()).hexdigest(),
 'renderManifestSha256':hashlib.sha256(render_path.read_bytes()).hexdigest(),
 'counts':{'sources':len(sources),'pdfs':sum(len(s['pdfs'])for s in sources),
           'pages':sum(s['pages']for s in sources),'passed':len(sources),'failed':0,
           'contactSheets':sum(len(p['contacts'])for s in sources for p in s['pdfs']),
           'fullSizeDetailPages':sum(len(v)for v in DETAILS.values())},
 'issues':[],
 'notes':[
   'Some tunes retain a sparse final page because all written bars/rests are preserved under the common four-measures-per-system layout; this was not mistaken for missing music.',
   'Repeated image-header content appeared suppressed in some small displayed rasters. Independent Poppler/PDFium raster and a header crop proved the actual PDF content complete; no product defect was inferred from the display effect.',
   'Label-fixed exports and the last Plenty rehearsal-letter fix are included in the recorded hashes and evidence.',
 ],
 'sources':sources,
}
target=BATCH/'visual-qa-016-089-132.json'
target.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'file':str(target),**result['counts']},ensure_ascii=False))
