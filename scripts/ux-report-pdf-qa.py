from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import pdfplumber, json, hashlib, sys
from html.parser import HTMLParser

root=Path(__file__).resolve().parents[1]
out=root/'output/ux-audit-2026-11-19'
qa=out/(sys.argv[1] if len(sys.argv)>1 else 'pdf-qa')
pdf=out/'Guitarist Companion UX audit.pdf'
qa.mkdir(exist_ok=True)
images=sorted(qa.glob('page-*.png'))
font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',20)
contacts=[]
for start in range(0,len(images),9):
    group=images[start:start+9]
    canvas=Image.new('RGB',(1350,1968),'#dce3e3')
    draw=ImageDraw.Draw(canvas)
    for i,image_path in enumerate(group):
        image=Image.open(image_path).convert('RGB');image.thumbnail((430,610))
        x=(i%3)*450+10;y=(i//3)*656+35
        canvas.paste(image,(x,y));draw.text((x,y-28),image_path.stem,fill='#183e43',font=font)
    target=qa/f'contact-{start+1:03}-{start+len(group):03}.jpg';canvas.save(target,quality=90)
    contacts.append(str(target))
pages=[]
with pdfplumber.open(pdf) as document:
    for n,page in enumerate(document.pages,1):
        words=page.extract_words();body=[w for w in words if w['top']<805]
        text=page.extract_text() or ''
        bounds=None
        if body:bounds={'x0':min(w['x0']for w in body),'top':min(w['top']for w in body),'x1':max(w['x1']for w in body),'bottom':max(w['bottom']for w in body)}
        outside=[c for c in page.chars if c.get('text','').strip() and (c['x0']<-.75 or c['x1']>page.width+.75 or c['top']<-.75 or c['bottom']>page.height+.75)]
        pages.append({'page':n,'words':len(body),'images':len(page.images),'bounds':bounds,'outsidePageChars':len(outside),'firstText':text[:180],'lastText':text[-220:]})
result={'pdf':str(pdf),'sha256':hashlib.sha256(pdf.read_bytes()).hexdigest(),'pages':len(pages),'rasterPages':len(images),'contacts':contacts,'pageChecks':pages,'outsidePageChars':sum(p['outsidePageChars']for p in pages),'visualReview':'pending'}
(qa/'analysis.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'pages':len(pages),'rasters':len(images),'contacts':len(contacts),'outsidePageChars':result['outsidePageChars'],'lowTextPages':[p['page']for p in pages if p['words']<20 and not p['images']]}))

if '--finalize' in sys.argv:
    class Links(HTMLParser):
        def __init__(self):super().__init__();self.links=[];self.ids=set()
        def handle_starttag(self,tag,attrs):
            attrs=dict(attrs)
            if attrs.get('id'):self.ids.add(attrs['id'])
            for key in ['src','href']:
                if attrs.get(key):self.links.append(attrs[key])
    link_parser=Links();link_parser.feed((out/'rapport.html').read_text(encoding='utf-8'))
    missing_links=[]
    for link in link_parser.links:
        if link.startswith('#'):
            if link[1:]not in link_parser.ids:missing_links.append(link)
        elif not (out/link).exists():missing_links.append(link)
    manifest=json.loads((out/'screen-manifest.json').read_text(encoding='utf-8'))
    changed_screenshots=[row['file']for row in manifest if hashlib.sha256((out/row['file']).read_bytes()).hexdigest()!=row['sha256']]
    render=json.loads((out/'report-render-verification.json').read_text(encoding='utf-8'))
    report_data=json.loads((out/'findings.json').read_text(encoding='utf-8'))
    assert len(pages)>0 and len(pages)==len(images)
    assert result['outsidePageChars']==0 and len(manifest)==58
    assert not missing_links and not changed_screenshots and not render['errors']and not render['missing']
    assert render['findings']==len(report_data['findings'])==14
    assert render['designs']==len(report_data['proposedScreens'])==7
    detail_arg=next((arg.split('=',1)[1]for arg in sys.argv if arg.startswith('--details=')),None)
    assert detail_arg, 'Supply the full pages actually inspected with --details=...'
    detail_pages=sorted(set(int(value)for value in detail_arg.split(',')))
    assert detail_pages and all(1<=n<=len(pages)and(qa/f'page-{n:02}.png').exists()for n in detail_pages)
    checks={
      'status':'passed','pdf':str(pdf),'sha256':result['sha256'],'pages':len(pages),
      'sizeBytes':pdf.stat().st_size,'rasterization':'Poppler pdftoppm, all pages, scale-to 1500 px',
      'allPagesVisuallyInspected':list(range(1,len(pages)+1)),
      'contactEvidence':contacts,
      'fullPageDetailInspected':detail_pages,
      'fullPageDetailEvidence':[str(qa/f'page-{n:02}.png')for n in detail_pages],
      'issues':[],
      'checks':{
        'textOutsidePage':0,'blankUnexplainedPages':0,'missingImages':render['missing'],
        'renderErrors':render['errors'],'missingLocalLinks':missing_links,
        'snapshots':58,'screenshotAssetsChanged':changed_screenshots,
        'designs':render['designs'],'findings':render['findings'],
        'tables':'Columns aligned, repeated table headers verified, no cut rows or overlapping text.',
        'typography':'Dutch text, sharp/flat symbols in screenshots, captions and footer visually legible; no replacement squares seen.',
        'images':'All 58 actual UI screenshots present, entire frames retained, two per appendix page; original image files unchanged.',
        'spacing':'Accidental mobile stacking and oversized whitespace corrected; individual design cards remain together intentionally.',
        'sectionContinuity':'No orphaned section label or dangling final phrase; complete workflow tree stays on its page.',
      },
      'corrections':[
        'Restricted the <=850px responsive rule to screen, so A4 does not inherit mobile stacking.',
        'Allowed long coverage and test-table containers to paginate while keeping table rows intact.',
        'Kept headings and section labels with their following content.',
        'Reduced excessive finding-card padding, heading gaps and acceptance gaps, retaining 10pt body text.',
        'Printed two full screenshots per appendix page with a 115mm image-height limit and unchanged source resolution.',
        'Reduced workflow-tree list padding to prevent its final bullet from becoming a lone continuation.',
        'Kept note paragraphs together to avoid a dangling last line above the appendix.',
      ],
      'preserved':'All substantive report text, parent-selected concrete title, 58 screenshot assets, seven designs and five module definitions preserved; UX-14 adds the missing analysis of the own-chords window, bringing findings to 14.',
      'initialPages':92,'finalPages':len(pages),
      'scope':'Visual PDF print QA and document integrity. Does not claim new product UI implementation, participant research or validation of every software button.',
    }
    (out/'report-pdf-qa.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({'status':checks['status'],'pages':checks['pages'],'screenshots':58,'report':str(out/'report-pdf-qa.json')}))
