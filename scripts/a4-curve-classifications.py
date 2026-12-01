"""Record visual classifications of all 66 unresolved source contours.

The source crops were read individually. These are review conclusions, not a
rule inferred merely from matching a contour size or a closed measure clock.
This script does not change a music model or erase any source uncertainty.
"""
import json
from collections import Counter
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'test-results/a4-batch'
evidence=json.loads((BASE/'curves-review/evidence.json').read_text(encoding='utf8'))
wing_sources={
 'fc84ed4960bb','76142d528f30','5ddfdd03766a','6956453f8b1e',
 '73a2654bcb3b','01047393cb6b','1f8d28ff5a3a','8ef77dda97eb','e0c1d99b5b89'
}
details={
 '193c4f9b325c':{
  1:('slur-different-pitches','Maat 13: F#4 naar G4, respectievelijk een zestiende en achtste. De gedrukte boog verbindt verschillende toonhoogten; samenvoegen als bindboog zou een gespeelde noot verliezen.')},
 'c6f336b6faef':{
  1:('slur-different-pitches','Maat 2: F4-zestiende naar G4-zestiende. De aansluitende G4-kwart is afzonderlijk en correct met G4 gebonden; de gemarkeerde eerdere boog is een fraseringsboog.'),
  2:('open-ended-bow-without-target','Maat 20: korte open boog na de laatste G4-zestiende richting een kwart rust. Er staat geen tweede noot aan het rechtereind; geen bindboog naar een verzonnen noot toegevoegd.')},
 '8b4662d7dd58':{
  1:('repeat-barline-wing','Bovenste krul aan de herhalingsmaatstreep aan het begin; dit is onderdeel van de maatstreep.'),
  2:('repeat-barline-wing','Onderste krul aan dezelfde beginherhalingsmaatstreep.'),
  3:('repeat-barline-wing','Bovenste krul aan de eindherhalingsmaatstreep naast de tweede ending.'),
  4:('repeat-barline-wing','Onderste krul aan dezelfde eindherhalingsmaatstreep.'),
  5:('fermata-glyph-contour','Maat 26, derde tel: boog van het fermatateken boven Bb4. Geen nootbindboog. Het model bewaart reeds de maattekst "Fermata op de derde tel"; exact fermatateken/duur is geen opgegeven numerieke verlenging.'),
  6:('fermata-glyph-contour','Maat 26, derde tel: stip van hetzelfde fermatateken. Geen tweede boog of notenkop.')},
 '2d3ec76a6d5a':{
  1:('slur-different-pitches','Maat 42: Db5-zestiende naar C5-gepunte achtste; verschillende toonhoogten, dus een fraseringsboog.')},
 'ee5fc505e29e':{
  1:('repeat-jump-tie','Maat 33: laatste C5-achtste met open rechterboog aan de eindherhaling. Bij herhalen sluit deze aan op de C5-halve aan het begin van maat 2, zoals de bronopmaat eveneens doet. De lineair volgende laatste ending begint op F4: daarheen mag geen bindboog worden getekend. Het aantal herhalingen is alleen "Several times" gedrukt; dat aantal blijft onbepaald.')},
 '2b4b70ceca1a':{
  1:('slur-different-pitches','Maat 38: Eb4-kwart naar F4-kwart. De boog is een fraseringsboog tussen verschillende tonen, geen duurverlenging.')},
 '112b50223ea7':{
  1:('open-ended-bow-without-target','Maten 2–3: G4-halve met een open rechterboog naar de maatstreep; de volgende maat begint met een kwart rust. Geen volgende G4 als doel gedrukt.'),
  2:('open-ended-bow-without-target','Maten 10–11: dezelfde open rechterboog van G4-halve richting de maatstreep; daarna kwart rust.'),
  3:('open-ended-bow-without-target','Maten 26–27: dezelfde open rechterboog van G4-halve richting de maatstreep; daarna kwart rust.')},
 '19d35941c1c0':{
  1:('tie-already-preserved','Maat 93, bovenstem D5: tweede achtste op tel 1.5 naar de achtste op tel 2. Native score bevat bij beide noten reeds tieStart/tieEnd. Contour bleef uitsluitend als oude auditmelding achter.'),
  2:('tie-already-preserved','Maat 93, onderstem D4: dezelfde achtstebinding. Native score bevat reeds tieStart/tieEnd. Geen tweede reparatie uitgevoerd.')},
 'acccfeac10d4':{
  1:('open-ended-bow-without-target','Maten 32–33: F4-hele met een lange open rechterboog naar de maatstreep; daarna kwart rust. Dit is geen bindboog naar een aanwezige volgende noot. De bedoelde loslaatduur is niet numeriek gedrukt.')},
}
review={}
for sha,source in evidence.items():
    records=[]
    for curve in source['curves']:
        number=curve['id']
        if sha in wing_sources:
            classification='repeat-barline-wing'
            explanation='De gemarkeerde contour is zichtbaar een bovenste of onderste krul van een herhalingsmaatstreep. Er ligt geen notenpaar aan de uiteinden; niet als muziekboog interpreteren.'
        else:
            classification,explanation=details[sha][number]
        mark=curve['mark']
        records.append({
            'id':number,'classification':classification,'page':mark['page'],
            'system':mark['system'],'measures':curve['bars'],'bounds':mark['curve'],
            'sourceCrop':f'curves-review/{curve["crop"]}',
            'reviewMethod':'Visueel gelezen in vergroting van de oorspronkelijke PDF-render; vergeleken met bronhoogten en ritmische offsets uit de directe vectoraudit.',
            'evidence':explanation,
            'nearbySourceEvents':curve['events'],
        })
    counts=dict(Counter(c['classification']for c in records))
    limitations=[]
    if any(c['classification']=='slur-different-pitches'for c in records):
        limitations.append('Fraseringsbogen zijn correct niet als toonbindbogen toegepast; hun precieze grafische weergave is nog niet als apart native slur-object bewaard.')
    if any(c['classification']=='open-ended-bow-without-target'for c in records):
        limitations.append('Open bronbogen zonder tweede noot blijven als bronbewijs/waarschuwing beschikbaar. Er is geen fictieve noot of vaste verlengingsduur toegevoegd; het open boogteken wordt niet exact in de nieuwe notatie gereproduceerd.')
    if any(c['classification']=='repeat-jump-tie'for c in records):
        limitations.append('Een bindboog over een terugsprong bij herhalen vraagt aparte weergave en afspeelondersteuning; geen foutieve lineaire binding aan de volgende F4-ending maken.')
    if sha=='8b4662d7dd58':limitations.append('Het fermatateken is semantisch als tekst op maat 26/tel 3 bewaard; een exacte holdduur staat niet in de bron.')
    review[sha]={
        'name':source['name'],'sourcePdf':source['sourcePdf'],'unresolvedContourCountBeforeReview':len(records),
        'classificationCounts':counts,'curves':records,'remainingLimitations':limitations,
        'wholeSourceVerified':False,
    }
output={
 'kind':'original-source-unresolved-curve-review',
 'method':'Alle 66 gemarkeerde contouren uit 18 bronnen afzonderlijk visueel gelezen; de originele PDF is leidend. Een ander getal voor broncontouren is geen automatisch bewijs van verloren noten.',
 'summary':{'sources':len(review),'contours':sum(len(r['curves'])for r in review.values()),
            'classifications':dict(Counter(c['classification']for r in review.values()for c in r['curves']))},
 'sources':review,
}
(BASE/'curves-review.json').write_text(json.dumps(output,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps(output['summary']))
