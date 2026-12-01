"""Individual original-page form reviews, second alphabetical half."""
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];BATCH=ROOT/'test-results/a4-batch'
INV={f['sha256'][:12]:f for f in json.loads((BATCH/'inventory/manifest.json').read_text(encoding='utf8'))['files']}

# Every entry follows an individual reading of all its original source pages.
# Segments are one-based written bars, never newly created printed repeats.
SPECS={
 '705f48e87443':dict(summary='32 written measures with no repeat, alternate-ending or navigation sign; read once in printed order.'),
 'd9e474e175ff':dict(summary='A occupies1-32; B33-48. The header explicitly says B) maar een keer; no repeats are printed.',
     marks={1:{'sectionName':'A'},33:{'sectionName':'B','text':'B) maar een keer'}},choices=['Read A then B once, preserving the explicit one-time B instruction.']),
 '28c8b874f881':dict(summary='Opening pickup1; forward repeat2 and backward33. The unnumbered first branch33 says Several times; final branch34 says Last time.',
     marks={2:{'repeatStart':True},33:{'repeatEnd':2,'text':'Several times'},34:{'text':'Last time'}},
     literal=[(33,33,'Several times'),(34,34,'Last time')],segments=[(1,33),(2,32),(34,34)],explicit=True),
 '116b2ae44f71':dict(summary='32 measures in2/4; a double section bar follows16. No repeat or ending sign.',marks={16:{'doubleBarline':True}}),
 '80f56bd68c16':dict(summary='Intro1-5 including the opening pickup; theme repeat6-37, final branch38. The two brackets say several times and Last time.',
     marks={1:{'sectionName':'Intro'},6:{'repeatStart':True},37:{'repeatEnd':2,'text':'several times'},38:{'text':'Last time'}},
     literal=[(37,37,'several times'),(38,38,'Last time')],segments=[(1,37),(6,36),(38,38)],explicit=True),
 'c2aa53b76cf0':dict(summary='Pickup1; repeat opens2 and closes33. The first bracket33 has no printed number or words; the last bracket34 says last time.',
     marks={2:{'repeatStart':True},33:{'repeatEnd':2},34:{'text':'last time'}},
     literal=[(33,33,''),(34,34,'last time')],segments=[(1,33),(2,32),(34,34)],explicit=True),
 'ca39db825d2d':dict(summary='32 measures written out with no repeat, ending, DC/DS or coda; read once through.'),
 'e7fa301f8510':dict(summary='Pickup1 precedes the theme. The source has a backward repeat at33 but no forward repeat; bracket33 says Several times,34 Last time.',
     marks={33:{'repeatEnd':2,'text':'Several times'},34:{'text':'Last time'}},literal=[(33,33,'Several times'),(34,34,'Last time')],
     segments=[(1,33),(2,32),(34,34)],explicit=True,
     choices=['Choose two theme rounds, opening pickup1 once, then reprise from the first complete bar2. The missing forward repeat is not invented on the sheet; this source-specific practice start is explicit.']),
 '2b4b70ceca1a':dict(summary='Pickup1; forward repeat2 and backward41. The first bracket41 is unnumbered; the closing42 bracket says Last time. A double section boundary follows17.',
     marks={2:{'repeatStart':True},17:{'doubleBarline':True},41:{'repeatEnd':2},42:{'text':'Last time'}},
     literal=[(41,41,''),(42,42,'Last time')],segments=[(1,41),(2,40),(42,42)],explicit=True),
 '2bffaa5691eb':dict(summary='Pickup1; repeat2-33. The Several times bracket spans32-33; Last time starts34 only, and35-39 continue the written final tag.',
     marks={2:{'repeatStart':True},32:{'text':'Several times'},33:{'repeatEnd':2},34:{'text':'Last time'}},
     literal=[(32,33,'Several times'),(34,34,'Last time')],segments=[(1,33),(2,31),(34,39)],explicit=True),
 '7689dea1f401':dict(summary='32 written bars with no repeat, volta or navigation command; read once.'),
 'd69651cf5d7a':dict(summary='32 written bars, including the written return of the opening material; there are no repeat signs or alternate endings.'),
 '38f8c243e2b6':dict(summary='One introductory pickup/rest bar1; forward repeat2, Several times bracket32-33 closes33, Last time bracket34-35 forms the final two bars.',
     marks={2:{'repeatStart':True},32:{'text':'Several times'},33:{'repeatEnd':2},34:{'text':'Last time'}},
     literal=[(32,33,'Several times'),(34,35,'Last time')],segments=[(1,33),(2,31),(34,35)],explicit=True),
 '09556935ab86':dict(summary='32 written measures with no repeat or alternate-ending instruction; the ending is fully written out.'),
 '112b50223ea7':dict(summary='32 written measures; no forward/backward repeats, numbered endings or navigation words are printed.'),
 'c30debb61e57':dict(summary='Four-bar intro1-4; forward repeat5 and backward36. Bracket36 says Several times and37 Last time.',
     marks={5:{'repeatStart':True},36:{'repeatEnd':2,'text':'Several times'},37:{'text':'Last time'}},
     literal=[(36,36,'Several times'),(37,37,'Last time')],segments=[(1,36),(5,35),(37,37)],explicit=True),
 '6ad5d0ac5535':dict(summary='Opening pickup1 and first12-bar blues theme2-13 are written once; the second12-bar block14-25 has a forward/backward repeat pair.',
     marks={14:{'repeatStart':True},25:{'repeatEnd':2}},segments=[(1,25),(14,25)]),
 'd293b34ba837':dict(summary='Printed Intro1-4; theme repeat opens5 and closes36. There are no alternate endings.',
     marks={1:{'sectionName':'Intro'},5:{'repeatStart':True},36:{'repeatEnd':2}},segments=[(1,36),(5,36)]),
 '09a9eca079ff':dict(summary='Opening material1-9 ends at a double boundary; the sole repeat is10-37. No alternate ending or additional return is printed.',
     marks={9:{'doubleBarline':True},10:{'repeatStart':True},37:{'repeatEnd':2}},segments=[(1,37),(10,37)]),
 '19d35941c1c0':dict(summary='All3 pages reviewed. Intro and A share repeat1-12, first ending12/second13. B repeats14-25, ending25/26. C27-30 is written out with Zie intro, not a new jump. D31,E39,F47,G63/79/95 continue linearly to110.',
     marks={1:{'repeatStart':True},12:{'volta':[1],'repeatEnd':2},13:{'volta':[2]},14:{'repeatStart':True},25:{'volta':[1],'repeatEnd':2},26:{'volta':[2]},110:{'finalBarline':True}},
     segments=[(1,12),(1,11),(13,25),(14,24),(26,110)],
     choices=['Both printed repeat pairs are read twice. The repeated G labels for As, Trb and Coll are preserved rather than renamed.',
       'The14-bar rest79-92 is actual timed silence;93-94 follow it and collective G starts95. The source guide part retains its Tp/As/Tb cues and second-time break instructions, without silently inventing a guitar/bass orchestration.'],
     observations=['Trombone break3-4; second-time trombone break16-17; second-time alto sax break20-21; written repeated-intro trombone break29-30.',
       'The source explicitly labels G at63(As),79(Trb) and95(Coll). The three repeated letters are source text, not automatic section-number errors.']),
 '8ef77dda97eb':dict(summary='Opening16 written bars; a forward repeat starts17 and closes48, with no alternate ending or return command.',
     marks={17:{'repeatStart':True},48:{'repeatEnd':2}},segments=[(1,48),(17,48)]),
 '21485d2aeb88':dict(summary='33 written bars including initial rests/pickup1. No repeats or ending brackets. The final bar33 visibly ends with the final thin/thick boundary.',marks={33:{'finalBarline':True}}),
 'bd46c03889cd':dict(summary='Pickup1; forward repeat2 and backward33. First branch33 says Several times; final branch34 says Last time.',
     marks={2:{'repeatStart':True},33:{'repeatEnd':2,'text':'Several times'},34:{'text':'Last time'}},
     literal=[(33,33,'Several times'),(34,34,'Last time')],segments=[(1,33),(2,32),(34,34)],explicit=True),
 '80d5f4a4ce65':dict(summary='32 fully written measures. No repeat signs, alternate-ending brackets or navigation words are printed.'),
 '98d425f3dee1':dict(summary='Opening pickup1; backward repeat33 without a printed forward repeat. Several times is over33, Last time over34.',
     marks={33:{'repeatEnd':2,'text':'Several times'},34:{'text':'Last time'}},literal=[(33,33,'Several times'),(34,34,'Last time')],
     segments=[(1,33),(2,32),(34,34)],explicit=True,
     choices=['Choose two theme rounds with the introductory pickup1 once and reprise from the first full bar2. This addresses the unprinted forward start as an explicit practice reading; the sheet receives no invented repeat sign.']),
 '64ba89085a78':dict(summary='Pickup1; forward repeat2. Diverse malen bracket32-33 closes33; Laatste maal bracket34 covers34 only and35-38 continue the final tag. The double boundary after31 is real.',
     marks={2:{'repeatStart':True},31:{'doubleBarline':True},32:{'text':'Diverse malen'},33:{'repeatEnd':2},34:{'text':'Laatste maal'}},
     literal=[(32,33,'Diverse malen'),(34,34,'Laatste maal')],segments=[(1,33),(2,31),(34,38)],explicit=True),
}

def main():
 records={}
 for sha,spec in SPECS.items():
  source=INV[sha];score=json.loads((BATCH/'ready'/sha/'score.json').read_text(encoding='utf8'));count=len(score['measures'])
  audit=json.loads((BATCH/'ready'/sha/'audit.json').read_text(encoding='utf8'));changes=[]
  for number,marks in spec.get('marks',{}).items():
   bar=audit['measures'][number-1];slot=sum(1 for b in audit['measures'][:number]if b['page']==bar['page']and b['system']==bar['system'])
   changes.append({'number':number,'marks':marks,'evidence':{'page':bar['page'],'system':bar['system'],'barInSystem':slot,'note':spec['summary']}})
  order=[n for a,b in spec.get('segments',[(1,count)])for n in range(a,b+1)]
  assert all(1<=n<=count for n in order)
  choices=spec.get('choices',[])
  if spec.get('literal'):choices=choices+['Two total theme rounds are the chosen practice count for the unnumbered repeated/final branch. Several times/Last time words remain literal; no printed numeric1./2. is fabricated.']
  elif spec.get('segments')and sha!='19d35941c1c0':choices=choices+['The printed repeat pair is realized twice as the finite practice setting; no additional live chorus rounds are assumed.']
  elif not choices:choices=['One pass through the written score; no unprinted repeats or jumps are added.']
  record={'name':source['name'],'sourceSha256':source['sha256'],'sourceMeasureCount':count,
    'pagesReviewed':list(range(1,len(source['pages'])+1)),'pageImages':[p['render']for p in source['pages']],
    'reviewMethod':'Individual original PDF pages inspected for all repeat dots, bracket endpoints and exact words; native form compared by written measure.',
    'measures':changes,'sourceObservations':[spec['summary'],*spec.get('observations',[])],
    'practiceChoices':choices,'expectedPerformanceOrder':order,'unresolved':[],'printedFormChecked':True}
  if spec.get('explicit'):record['performanceOrder']=order
  if spec.get('literal'):record['literalEndings']=[{'from':a,'to':b,'text':text}for a,b,text in spec['literal']]
  records[sha]=record
 target=BATCH/'remaining-form-review-agent.json';target.write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf8')
 print(json.dumps({'sources':len(records),'sourcePages':sum(len(r['pagesReviewed'])for r in records.values()),'explicitPracticeRoutes':sum('performanceOrder'in r for r in records.values())}))

if __name__=='__main__':main()
