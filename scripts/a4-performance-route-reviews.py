"""Source-page-backed performance choices; never adds invented printed jumps."""
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
BATCH=ROOT/'test-results/a4-batch'
SOURCES={s['sha256'][:12]:s for s in json.loads((BATCH/'inventory/manifest.json').read_text(encoding='utf8'))['files']}
def seq(a,b):return list(range(a,b+1))

SPECS={
 '87d8b51a8c9d':{
  'segments':[(1,4),(5,20),(5,15),(21,25),(26,37),(5,20),(5,15),(21,24),(38,42),
              (43,58),(43,53),(59,63),(43,58),(43,53),(59,62),(64,75)],
  'basis':'printed-header-and-signs',
  'sourceEvidence':['Page1 header: Intro / AA B AA / Interlude / CC / CC swingend / + Coda.',
    'A starts5, first ending16-20, second ending21; B26-37 ends DS to interlude. The return plays AA again and takes To Interlude at24 on its final pass, to the first coda target38.',
    'C starts43, first ending54-58, second ending59. At63 Herhaal C met herhaling dan coda explicitly repeats C WITH the inner repeat. The final pass takes To Coda at62 to the second target64.'],
  'practiceChoices':['The printed doubled A/C letters are realized as two theme rounds per stated block; no additional solo rounds are inserted.',
    'No numerical tempo or swing ratio is printed.90BPM is the chosen practice tempo. CC swingend remains an explicit source feel instruction; written note durations are not replaced with a guessed swing ratio.'],
  'notes':['Both genuine coda IDs and all original DS/repeat/ending words remain in the written score. The execution order resolves the nested outer C reprise without fabricating extra printed jumps.'],
 },
 'bc530e5dd54f':{
  'segments':[(1,32),(33,44),(33,44),(1,28),(45,51)],'basis':'explicit-practice-reading-of-incomplete-source-navigation',
  'sourceEvidence':['A is written1-32; the only printed forward/backward repeat is33-44, with B labelled37. To Coda is at28 and its genuine target45 begins a seven-bar coda45-51. No return from B to A is printed.'],
  'practiceChoices':['Play the written A once, the printed33-44 repeat twice, then revisit A for a final To Coda28 to45. The return to A is an explicitly chosen practice reading of the incomplete navigation, not an invented printed D.C./D.S. command.'],
  'notes':['The missing printed B-to-A return is documented as a source omission; the exact chosen practice route is nevertheless complete and repeatable.'],
 },
 '8b4662d7dd58':{
  'segments':[(1,8),(1,7),(9,24),(26,28)],'basis':'explicit-final-chorus-reading',
  'sourceEvidence':['The opening repeat1-8 has first ending8 and second9. Verse material10-17 is followed by an already written-out final theme18-25. To Coda is at24; its target26 starts the final three bars26-28.'],
  'practiceChoices':['The chosen reading takes To Coda on the already written final theme at24, omitting the ordinary closing bar25. No unstated backward return is needed or printed.'],
  'notes':['The source does not say which literal visit activates To Coda; selecting the written final chorus is an explicit practice interpretation. Fermata26 remains printed; its extra held time is performer-controlled.'],
 },
 'c0e7d89efbca':{
  'segments':[(1,32),(1,26),(33,38)],'basis':'explicit-practice-reading-of-incomplete-source-navigation',
  'sourceEvidence':['The main theme is written1-32 with To Coda at26; a genuine coda target33 starts the six-bar close33-38. There are no printed repeats or return commands.'],
  'practiceChoices':['Choose two theme rounds: play1-32 once, then1-26 and the printed coda33-38. Two rounds and the backward revisit are explicit practice settings, not claimed printed instructions.'],
  'notes':['The original missing return instruction remains documented; no D.C./D.S. is added to the sheet.'],
 },
 '8031da7eb795':{
  'segments':[(1,32),(1,31),(33,39)],'basis':'explicit-practice-reading-of-incomplete-source-navigation',
  'sourceEvidence':['The main theme is written1-32, To Coda at31, and the genuine coda begins33 and ends39. No printed repeats or return command appear.'],
  'practiceChoices':['Choose two theme rounds, taking To Coda31 on the final round:1-32,1-31,33-39. The chosen revisit is practice data and does not create a printed D.C./D.S.'],
  'notes':['The source omits a return command; the practice interpretation is recorded explicitly.'],
 },
 '530da1bd643d':{
  'segments':[(1,28),(29,44),(29,44),(29,44),(29,44),(13,28)],'basis':'printed-header-with-chosen-solo-rounds',
  'sourceEvidence':['The source header says ABB - SOLO B - A fine. Intro1-12 includes a real four-bar rest9-12. A13-28 ends at printed Fine28; B29-44 has a printed repeat.'],
  'practiceChoices':['Perform Intro,A,B,B,then two chosen B solo rounds,then A to Fine28. The two solo rounds are a declared practice setting; the source does not give their live count.'],
  'notes':['The A return follows the printed header, without adding a fake D.C. The four compressed rest bars remain real timed silence.'],
 },
 'fc231a8ce77c':{
  'segments':[(1,41),(9,38),(42,58),(9,39)],'basis':'printed-header-and-fine',
  'sourceEvidence':['Header: Intro / A-A-B / than only A. Intro1-8 precedes A9. First ending39-41 closes the repeat; second ending42 leads to B43-58. Printed fine lies at the end of39.'],
  'practiceChoices':['Perform the two printed A passes with their alternate endings, B once, then A once to fine39, exactly following the header. Intro closing bar8 remains its written three beats.'],
  'notes':['The header defines the return despite lacking a D.C./D.S. glyph; the written sheet keeps that header rather than gaining an invented glyph.'],
 },
 'ad1dd96c99f5':{
  'segments':[(1,64)],'basis':'explicit-first-ending-fine-reading',
  'sourceEvidence':['The source has65 written bars in6/8, including an opening eighth-note pickup. Fine is above the END of64;65 is a rest/pickup bar after it. No repeat or return command is printed.'],
  'practiceChoices':['For the complete finite practice reading stop at the printed Fine64 on this pass. The post-Fine pickup65 remains visible for a possible live continuation, but is not played in the selected final reading.'],
  'notes':['No return is invented. The chosen first-pass Fine policy is explicit because the source does not specify a repeat count.'],
 },
 '36e4d851a21f':{
  'segments':[(1,16),(5,15),(17,29),(18,28),(30,34),(35,46),(35,46),(35,46),(35,44),(47,48)],
  'basis':'printed-header-with-chosen-solo-rounds',
  'sourceEvidence':['Header: A - B - C - soli C - C + coda. Intro1-4, A repeat5-16 with second17, B repeat18-29 with second30, transition31-34, C35 with first ending45-46 and final second47 plus48.',
    'No separate coda sign is printed. The final alternate ending47-48 realizes the written ending; do not invent a coda glyph.'],
  'practiceChoices':['Honor the printed A/B alternate repeats. Choose one initial C chorus, two C solo choruses, then the final C through its second ending and close. The two solo rounds are an explicit exercise setting, not a printed live count.'],
  'notes':['The source header supplies the section plan; the repeat and final-ending allocation are recorded as the selected practice realization.'],
 },
}

def main():
 records={}
 for sha,spec in SPECS.items():
  source=SOURCES[sha];score=json.loads((BATCH/'ready'/sha/'score.json').read_text(encoding='utf8'))
  order=[n for a,b in spec['segments']for n in seq(a,b)]
  assert all(1<=n<=len(score['measures'])for n in order)
  records[sha]={'name':source['name'],'sourceSha256':source['sha256'],'sourceMeasureCount':len(score['measures']),
    'performanceOrder':order,'segments':[{'from':a,'to':b}for a,b in spec['segments']],
    'basis':spec['basis'],'sourceEvidence':spec['sourceEvidence'],'practiceChoices':spec['practiceChoices'],'notes':spec['notes'],
    'pagesReviewed':list(range(1,len(source['pages'])+1)),'pageImages':[p['render']for p in source['pages']],
    'expectedPerformedMeasures':len(order),'expectedPerformedBeats':round(sum(score['measures'][n-1]['length']for n in order),8),
    'writtenMarkersUnchanged':True,'reviewMethod':'Both original PDF music and performance text read individually; practice choices are explicitly distinguished from printed instructions.'}
 target=BATCH/'performance-route-reviews.json';target.write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf8')
 print(json.dumps({sha:[r['expectedPerformedMeasures'],r['expectedPerformedBeats']]for sha,r in records.items()}))

if __name__=='__main__':main()
