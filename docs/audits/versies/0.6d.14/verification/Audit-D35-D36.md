# Guitarist Companion 0.6d.14 · verwerking van D35 en D36

Auditbron is het Word-document van 2 december 2026. De vier Windows-proeven draaiden zichtbaar op de portable uit de centrale versiemap. De checksum is vóór en na de proeven gelijk. Alle 1.012 codetests slagen. [Testmanifest](windows/step0-portable-manifest.json) · [Codecontrole](codecontrole-d14.log)

De eerste proefbuild werd afgekeurd omdat een bestand tijdens het verpakken was gewijzigd. De herbouw controleert de inhoud van elk intern bestand met de checksum in het archief, vóór de portable wordt gemaakt. [Gecontroleerde build](bouw-d14.log)

## D35 · PDF-herkenning

De nulmeting gebruikt de bestaande herkenning van 0.6d.13. Zij vergelijkt 13 bronnen uit A4 met gecontroleerde noten en 11 andere PDF's met tellingen op de bronpagina's. Vier omslagen of blanco scans zijn gevolgd door metingen op de eerstvolgende muziekpagina. De vervolgproef las ook alle 132 A4-bestanden met een experimentele vectorlezer.

- **Baby brown C met modulaties.pdf.** De bestaande broncorrectie opent 81 van 81 exacte maten. In de ruwe herkenning volgt de afwijking van precies een octaaf in 39 maten een octaafteken dat Audiveris aan de G-sleutel toevoegde. De gedrukte sleutel heeft dat teken niet. In de nieuwe vectorproef ontbreken leesbare muziekfonttekens op beide pagina’s. De proef levert 0 van 81 exacte maten. [Verschillen per maat](pdf/Baby-Brown-verschillen.md)
- **Amazing Grace.** Het origineel levert 21 maten en twee partijen. Op een tijdelijke kopie met alleen de notenbalk leverde dezelfde herkenner 13 exacte maten in één partij. [Meetrapport PDF-herkenning](pdf/D35-overdracht.md)

De vectorproef heeft bij 108 van de 132 A4-PDF's de juiste maattelling. De audit vereist 81 van 81 exacte maten voor Baby Brown en een correcte maattelling op alle proefbestanden. D35 is daarom gestopt na stap 4. De portable gebruikt de bestaande PDF-import. [Vectorresultaten](pdf/vector-meting.json)

## D36 N1 · Kleurtoewijzingen

Voor alle 743 gerapporteerde afwijkingen is in 0.6d.13 de winnende CSS-declaratie geverifieerd. Twee aanvullende randwaarden bleken berekende kleuren voor randen van nul pixels. [Cascaderapport](kleurtoewijzingen/cascade/D36-cascade.md)

In 283 toestanden is elk van de 3.560 eerder ongemeten regels opnieuw nagelopen. 785 bereikten een zichtbaar element in een gewoon venster en 9 uitsluitend in emulatie. Bij 599 toonde de gemeten eigenschap de goedgekeurde kleur. Voor 2.535 was in de doorlopen toestanden geen passend element aanwezig. Het register geeft ook de verborgen en afgedekte elementen en de voorwaarden per regel. [Bereikrapport](kleurtoewijzingen/D36-bereikbaarheid.md)

## D36 N2 · Contrast op het werkelijke schermbeeld

De proef meet de tekst en de getekende achtergrond op dezelfde pixelposities. In Harmonie-opbouwen en bij het voorbereiden van een PDF was de bijna witte achtergrond in donkere thema's werkelijk zichtbaar. De Equalizer-tekst boven de grafiek was al leesbaar. De opnamekeuzes in dat paneel hadden wel een contrastprobleem.

Na herstel halen alle 195 gemeten teksten in 23 venstertoestanden minimaal 4,5:1. De laagste verhouding is 5,24:1. Dezelfde proef op de oorspronkelijke versie vond 124 waarden onder 4,5:1. De vergelijkingen gebruiken dezelfde venstergrootte van 1.424 × 921. Het goedgekeurde palet telt 44 kleuren in Licht, 51 in Donker en 47 in Hoog contrast, samen 104 unieke waarden. [Voor- en nabeelden](contrast/index.html) · [Nulmeting](contrast/nulmeting/d36-werkelijk-contrast.json) · [Contrastmeting](windows/d36-ui/d36-werkelijk-contrast.json)

## D36 N3 · Akkoorden alleen bij wisselingen

Met **Elke maat** aan staan **Begin van elke regel** en **Begin van elke pagina** aangevinkt en vergrendeld. Dat is zichtbaar in Akkoorden en Bladstijl. Na het uitzetten van alle drie de extra keuzes komen de getekende notatie, PDF-akkoordlabels en getekende grepen overeen met de oorspronkelijke standaard. [Akkoorden](windows/d32-chords/d36-akkoorden-elke-maat.png) · [Bladstijl](windows/d32-chords/d36-bladstijl-elke-maat.png) · [Herstelde standaard](windows/d32-chords/d36-standaard-hersteld.png) · [PDF na herstel](windows/d32-chords/d34-pdf-reset.pdf)
