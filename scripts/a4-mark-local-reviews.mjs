import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const batch=path.join(root,'test-results/a4-batch');
const reviewsPath=path.join(batch,'reviews.json');
const reviews=JSON.parse(await fs.readFile(reviewsPath,'utf8'));
const inventory=JSON.parse(await fs.readFile(path.join(batch,'inventory/manifest.json'),'utf8')).files;
const entries={
  'Weary blues C.pdf':{
    status:'gecontroleerd',summary:'110 maten en alle 519 geschreven noten hersteld; 14 rustmaten, alle hornstapels, modulatie, herhalingen en 59 akkoorden zijn behouden.',
    checks:['Alle drie oorspronkelijke pagina’s visueel nagezien en vergeleken met de bronreferentie.','Alle 519 nootkoppen komen één op één uit oorspronkelijke contouren; 29 bindbogen zijn gecontroleerd.','Rustblok 79–92 leidt correct naar 93–94 en het gedrukte anker 95.','Alle noten hebben een speelbare gitaarpositie, maximaal fret 17.','Project, MusicXML en MIDI heropend; 110 geschreven en 132 gespeelde maten.','Alle 10 uitvoerpagina’s gerenderd en visueel gecontroleerd.'],
    corrections:['Onterecht gesplitste herkende partijen als één volledige bronpartij hersteld.','Meerstemmige hornstapels blijven gelijktijdig; er zijn geen melodieën weggelaten.','Een maatstreep bij een voortekenwisseling is niet meer als extra lege maat geteld.','Het gedrukte 14-matenrustblok is uitgewerkt als echte rustmaten.','De aanwijzingen D en G/Trb staan bij de juiste maten.'],
    remaining:['De bron noemt geen vast oefentempo; de projectinstelling is aanpasbaar.']
  },
  'Creole Song C.pdf':{
    status:'gecontroleerd',summary:'25 geschreven maten, 93 noten, 19 rusten, 11 bindbogen en 28 akkoordtekens uit de bron gecontroleerd.',
    checks:['Volledige bronpagina visueel nagezien.','De oudere Anastasia-muziektekens zijn rechtstreeks uit hun lettertype en geometrie gelezen.','Alle nootkoppen, maatklokken en bindbogen zijn verantwoord.','Eerste einde bij 8, tweede einde bij 9; bronakkoorden visueel vergeleken.','Project, MusicXML, MIDI en alle drie PDF-pagina’s opnieuw gecontroleerd.'],
    corrections:['Beaming en losse vlaggen correct verwerkt.','Bindbogen uit losse vectorcontourstukken samengevoegd.','Ontbrekend openingsherhalingsteken volgens de gebruikelijke beginherhaling bij maat 1 aangeduid.'],
    remaining:['90 BPM is een oefeninstelling; de bron geeft geen tempo.']
  },
  'I know that someday C.pdf':{
    status:'gecontroleerd',summary:'De opmaat van drie tellen plus 32 volledige maten zijn behouden, met alle 91 noten, 7 bindbogen en 26 akkoorden.',
    checks:['Volledige bronpagina visueel nagezien.','Alle oorspronkelijke nootkoppen zijn uit de oudere muziekfont-glyphs verantwoord.','De eerste drie kwartnoten vormen een echte opmaat, zonder toegevoegde rust.','Alle lange bindbogen zijn nagezien; er verdwijnen geen boogstukken tussen twee maten.','Project, MusicXML, MIDI en alle drie PDF-pagina’s opnieuw gecontroleerd.'],
    corrections:['De opmaat is als Opmaat gelabeld en telt drie kwarttellen.','De volgende 32 maten hebben een eigen doorlopende nummering.'],
    remaining:['90 BPM is een oefeninstelling; de bron geeft geen tempo.']
  },
  'If you knew C.pdf':{
    status:'gecontroleerd-met-opmerkingen',summary:'24 maten, 108 noten, 25 bindbogen en 37 akkoorden gecontroleerd; de variabele slotcollectief-aanwijzing blijft letterlijk behouden.',
    checks:['Volledige oorspronkelijke pagina visueel nagezien.','Niet-gecodeerde muziek-CIDs zijn via de identieke oorspronkelijke fontglyphs ontcijferd.','Alle maatklokken sluiten, inclusief zes kwarttriolen en de latere achtstentriool.','Alle nootkoppen, bindbogen en akkoordtekens zijn verantwoord.','Project, MusicXML, MIDI en alle drie PDF-pagina’s opnieuw gecontroleerd.'],
    corrections:['Een ontbrekend uitgelezen sectie-einde voorkwam de juiste 24-maatsindeling; dit is hersteld.','De zes individuele trioolmarkeringen zijn als twee groepen van drie kwarttriolen verwerkt.','De tekst Bij slotcollectief deze 4 maten herhalen staat bij de juiste passage.'],
    remaining:['De tekst voor het slotcollectief schrijft geen vast aantal herhalingen voor. Die keuze is aan de speler; de standaardweergave bewaart de 24 geschreven maten.','90 BPM is een oefeninstelling.']
  },
  "Someday you'll be sorryC.pdf":{
    status:'gecontroleerd-met-opmerkingen',summary:'32 maten, alle 85 noten, 9 rusten, 11 bindbogen en 28 akkoordtekens gecontroleerd; één akkoordpositie is uit de gedrukte plaatsing afgeleid.',
    checks:['Volledige oorspronkelijke pagina visueel nagezien.','Alle nootkoppen, geschreven toonhoogten en ritmen volgen de bron-glyphs en balkgeometrie.','Alle lange bindbogen zijn verantwoord.','Project, MusicXML, MIDI en alle drie PDF-pagina’s opnieuw gecontroleerd.'],
    corrections:['Losse achtste vlaggen correct herkend.','De tweede Cm7-aanduiding in maat 12 staat op tel 3, passend bij de gedrukte middenpositie.'],
    remaining:['De exacte tel van Cm7 in maat 12 is niet expliciet in de bron aangegeven; de gedrukte middenpositie is als tel 3 geïnterpreteerd.','90 BPM is een oefeninstelling.']
  }
};
for(const[name,review]of Object.entries(entries)){
  const source=inventory.find(row=>row.name===name);if(!source)throw Error(name);
  reviews[source.sha256]={...review,exportDirectory:path.join(batch,'corrected',source.sha256.slice(0,12))};
}
await fs.writeFile(reviewsPath,JSON.stringify(reviews,null,2));
console.log(`Bronbeoordelingen: ${Object.keys(reviews).length}`);
