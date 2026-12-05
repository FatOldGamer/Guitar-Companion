# Guitarist Companion 0.6d.16 Portable

De G-sleutel loopt met dunne en dikke kalligrafische halen door in een ronde C. Voor 16 tot en met 48 pixels zijn de halen en schaal optisch aangepast. Het monogram is toegepast op het opstartscherm en de Windows-pictogrammen. [Opstartscherm](splash.png) · [Pictogramgroottes](symbool.png) · [Pictogram uit de Windows-portable](icoon-uit-portable.png)

## Opstarten

Drie geïsoleerde starts per versie op dezelfde Windows-pc. De tijden lopen vanaf het starten van de portable tot het eerste zichtbare venster. Er is niet geforceerd met een lege Windows-cache gestart. Beveiligingscontrole, schijfcache en achtergrondbelasting kunnen de tijd per start veranderen.

| Start | Hoofdvenster 0.6d.15 | Splashscreen 0.6d.16 | Hoofdvenster 0.6d.16 |
| --- | ---: | ---: | ---: |
| 1 | 55,20 s | 3,60 s | 23,94 s |
| 2 | 9,32 s | 0,14 s | 19,54 s |
| 3 | 52,17 s | 0,14 s | 18,99 s |

De mediaan voor het hoofdvenster ging van 52,17 naar 19,54 seconden. De portable groeide van 450 naar 521 MB. De nieuwe verpakking pakt direct uit naar een eigen tijdelijke map. Recente projecten laden nadat het eerste blad is opgebouwd. [Nulmeting](baseline-portable/startup.json) · [Meting van deze portable](icoon-portable/startup.json)

De codecontrole slaagde met 1.021 tests. De pakketcontrole weigerde een proefbuild zonder startpagina. Het splashscreen, de opstarttijd en de route van PDF naar bewerkbare partij en PDF-export zijn in de exacte gepubliceerde portable gecontroleerd. De repertoireproef en de lange-PDF-proef liepen in dezelfde 0.6d.16-code vóór de laatste verfijning van de pictogramafbeeldingen. [Codecontrole](codecontrole.log) · [Windows-testverslag](windows/step0-portable-manifest.json)

## PDF-herkenning en uitvoer

- Bij **Amazing Grace** houdt een keuze in het PDF-voorbeeld herkenbare TAB apart. Alle dertien maten zijn geïmporteerd en naar PDF geëxporteerd. De bron-PDF bleef in het project beschikbaar. De nootvergelijking telt inzet, toonhoogte, duur en maatsoort. Instrumentnaam, tempo en enkele akkoordsymbolen zijn als herkenningsconcept nog onjuist. [Proef](amazing-grace/audit-tab-preview.json) · [Export](amazing-grace/Amazing%20Grace.pdf)
- Een afzonderlijke afdrukproef gebruikte een tijdelijke kopie van dezelfde partij met gitaar als instrument. Alle zes TAB-lijnen zijn op beide gerenderde A4’s zichtbaar. [Onderkant van de laatste TAB](amazing-grace/Amazing-Grace-laatste-TAB.png) · [Gitaarafdruk](amazing-grace/Amazing%20Grace%20-%20gitaar%20en%20TAB.pdf)
- Vier geselecteerde pagina’s uit een PDF van 179 pagina’s liepen in 187 seconden door. De 32 maten kwamen mee. De herkenner maakte 20 partijsporen bij 14 zichtbare bronbalken. PDF en MIDI zijn gecontroleerd voor één partij. De herkenning van alle 179 pagina’s is nog niet beproefd. [Meerpagina-proef](pdf-herkenning/D38-grote-PDF-doorloop.md)
- De experimentele tekenpadherkenning mist in Weary Blues onder meer 14 rustmaten en voldoet nog niet aan de vrijgavecriteria. De volledige proef omvatte 130 andere A4-PDF’s. De herkenning blijft een proef. [Onafhankelijke toets](pdf-herkenning/D38-tekenpaden-onafhankelijke-toets.md)
- Voor Twijfelmaten slaagden de controles op het automatisch openen van de eerste twijfelmaat en de selectie per partij. De doelwaarde om minstens 95% van de echte herkenningsfouten te vinden is nog niet aangetoond.

## Kleurcontrole

De akkoordkaarten zijn leesbaar gemaakt in Donker en Hoog contrast. In de gerichte controle was de laagst gemeten tekstcontrastverhouding 5,66:1. De aanvullende scènes brachten 96 eerder afwezige kleurtoewijzingen in beeld. Voor de overige 2.439 ontbreekt nog zichtbaar bewijs. [Kleurmeting met voor- en nabeelden](kleuren/D36-vervolgmeting.md)
