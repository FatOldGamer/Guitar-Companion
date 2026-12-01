"""Save the human visual review of final-render source indices 89–132.

Every final page was viewed on its source contact sheet. Complex pages were
also read at full rendered size. This is layout QA, not a new pitch verdict.
"""
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'test-results/a4-batch'
manifest=json.loads((BASE/'final-renders/manifest.json').read_text(encoding='utf8'))
inventory=json.loads((BASE/'inventory/manifest.json').read_text(encoding='utf8'))
indices={source['sha256'][:12]:source['index']for source in inventory['files']}
full_pages={104:[1],113:[1,3,4],119:[1,2,5,8,9],131:[1]}
sources=[]
for entry in manifest:
    sha=entry['source']['id']
    index=indices[sha]
    if not 89<=index<=132:continue
    observations=[]
    if index in [104,131]:
        observations.append('Trioolverhouding staat bij gecombineerde notenbalk+TAB als één gedeeld teken onder TAB. Dit is bewust rendergedrag; bij uitgeschakelde TAB toont de renderer het teken bij de notenbalk. Geen verloren trioolgegevens.')
    if index==113:
        observations.append('Alle negen pagina’s gelezen, inclusief de 16+15 echte rustmaten. De gedrukte instrumentcue op maat44 en Coda/DC-teksten passen in hun eigen ruimte.')
    if index==119:
        observations.append('Alle elf pagina’s gelezen. Eerste-paginakop, intro-cues, meerregelige trombonebreak op pagina2, 14-matenrust op pagina8 en octaafbindbogen op pagina9 afzonderlijk vergroot gecontroleerd.')
    sources.append({
        'id':sha,'index':index,'name':entry['source']['name'],'part':entry['part'],
        'pages':entry['pages'],'status':'passed','issues':[],
        'checks':['alle pagina’s aanwezig en zichtbaar','notenbalk en TAB aanwezig','geen zichtbare afsnijding aan paginarand','geen zichtbare tekst-/muziekbotsingen','titels, maatnummers, akkoordtekens en paginanummers binnen het blad'],
        'evidence':entry['contacts']+[entry['images'][page-1]for page in full_pages.get(index,[])],
        'fullSizePagesReviewed':full_pages.get(index,[]),'observations':observations,
    })
if len(sources)!=44 or sorted(s['index']for s in sources)!=list(range(89,133)):
    raise ValueError('The recorded review must cover exactly the assigned 44 sources')
dixie=next(e for e in manifest if e['source']['id']=='ee5fc505e29e')
result={
 'kind':'final-pdf-visual-qa','sourceRange':[89,132],
 'method':'Alle pagina’s van de definitieve final-renders-manifest zijn visueel op hun contactbladen gelezen; complexe annotaties en dichte passages daarnaast op volledige afbeeldingsgrootte. Dit is een controle van de opmaak en vervangt de afzonderlijke bronnoot-/ritme-/vormaudit niet.',
 'summary':{'sources':len(sources),'pages':sum(s['pages']for s in sources),'passed':len(sources),'failed':0},
 'sources':sources,
 'additionalChecks':[{
  'id':'ee5fc505e29e','name':dixie['source']['name'],'page':3,
  'status':'passed','issues':[],
  'evidence':[dixie['images'][-1]],
  'finding':'Maat33-tekst "Bindboog bij herhaling naar maat 2" staat leesbaar boven de juiste maat, zonder overlap met maatnummer, akkoorden, noten of TAB. Er is terecht geen lineaire bindboog naar de daaropvolgende F-ending toegevoegd.',
 }],
}
(BASE/'visual-qa-089-132.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps(result['summary']))
