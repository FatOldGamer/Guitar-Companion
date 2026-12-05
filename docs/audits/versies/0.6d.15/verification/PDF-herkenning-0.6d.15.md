# Guitarist Companion 0.6d.15 · PDF-herkenning, grote bronnen en annuleren

De proefmap Bladmuziek telt 36 PDF’s. Na het samenvoegen van identieke bestanden blijven 34 bronnen en 1.573 pagina’s over. Er zijn boeken met gescande partijen, digitaal gegraveerde notatie en omslagen. De grootste gecontroleerde bron is Paganini’s eerste vioolconcert. De PDF bevat 220 pagina’s en is 58,6 MB groot. [Inventaris](inventaris.json)

## Grenzen en voortgang

Een lokale PDF mag maximaal 96 MiB en 500 pagina’s bevatten. Een gedeeltelijke selectie kan nu ook boven 80 pagina’s uitkomen. Dezelfde selectiegrens geldt in het voorbeeld, bij het indienen van de opdracht en bij het uitlezen van het herkenningsresultaat. De herkenningstijd is minstens zes minuten en groeit daarna met het aantal gekozen pagina’s, volgens drie minuten voorbereiding plus 75 seconden per pagina. Dit is de beschikbare tijd. Bij een snelle pagina eindigt de bewerking zodra die klaar is.

De projectgrenzen van 1.500 maten en 50.000 noten of akkoorden per import gelden ook voor herkende partituren. Grote orkestboeken kunnen uit meerdere projecten bestaan wanneer één herkenningsuitvoer de grens bereikt. De proef behandelt één late pagina volledig en start een bereik van 121 pagina’s om annuleren te testen.

Bij een bron-PDF boven 20 MiB bewaart het project een controlehash. De app houdt de PDF lokaal beschikbaar voor vergelijking, zodat het projectbestand klein blijft. Op een andere computer of nadat het lokale geheugen de bron heeft vervangen, kan dezelfde originele PDF opnieuw worden gekoppeld.

## Zichtbaar in de portable getest

- **Paganini, 220 pagina’s.** Het eigenlijke bronbestand opent en het PDF-voorbeeld stelt pagina 2 voor na het omslag. Annuleren in het voorbeeld start geen notenherkenning. Daarna is de herkenning van pagina’s 2–122 gestart. De knop **Annuleren** bleef zichtbaar tijdens het lezen. Na klikken eindigde de lokale herkenning als geannuleerd en stond het bestaande testproject weer in beeld. [PDF-voorbeeld](windows/d37-pdf/220-paginas.png) · [Annuleerknop tijdens de herkenning](windows/d37-pdf/annuleren-tijdens-herkenning.png) · [Project behouden](windows/d37-pdf/project-behouden.png)
- **Dvořák, achtste symfonie.** PDF-pagina 120 van de 179 pagina’s tellende bron is in 44 seconden door Audiveris gelezen. Alle 14 partijen en 7 maten kwamen beschikbaar. Het opgeslagen project is afzonderlijk ingelezen en bevat de controlehash van het origineel. De bronvergelijking toont pagina 120. De gekozen partij is naar PDF geëxporteerd. [Bewerkbaar blad](windows/d37-pdf/late-pagina-bewerkbaar.png) · [Bronvergelijking](windows/d37-pdf/origineel-na-heropenen.png) · [Geëxporteerde PDF](windows/d37-pdf/gekozen-pagina.pdf) · [Windows-proef](windows/d37-pdf/audit-d37-pdf.json) · [Gecontroleerd project](project-rondreis.json)

1.019 codetests slagen. Ook de zichtbare repertoireproef slaagt met 15 controles. De checksum van dezelfde portable is vóór en na beide proeven gecontroleerd. [Testmanifest](windows/step0-portable-manifest.json) · [Repertoireproef](windows/repertoire/audit-d8.json)

## Paginavoorstel en MusicXML-import

De voorcontrole van de eerste zes PDF-pagina’s gebruikt de op Bladmuziek afgestelde detectie van notenbalken. Op acht apart gehouden pagina’s waren zeven beslissingen over muziek of voorwerk juist. Eén uitslag bleef onzeker. Twee aanvullende muziekpagina’s met onregelmatige scans zijn na de controle ook als onzeker behandeld. Het voorstel om bij een latere pagina te beginnen slaat uitsluitend het eerste voorwerk over na een bewuste klik. Alle bronpagina’s blijven aanklikbaar. Balkentellingen zijn schattingen. [Afstelling en toetsset](paginacontrole/d37-pdf-layout-bewijs.md)

MusicXML-frasebogen met nummers tot 16 worden nu behouden. Dubbele of ongeldige bogen uit herkenning worden als twijfelgeval gemarkeerd met behoud van de noten. Hierdoor zijn Aurora en At the Shrine of the Rose bewerkbaar. Met dezelfde ruwe notenuitvoer was de vorige versie op beide stukken gestopt. [MusicXML-specificatie](https://www.w3.org/2021/06/musicxml40/musicxml-reference/data-types/number-level/) · [Onafhankelijke notenmeetlat](onafhankelijke-proeven/Bladmuziek-meetlat.md)

## Losse proef met getekende noten

Uit zes PDF-pagina’s in drie bestanden zijn 40 voorbeeldvormen voor 21 soorten muziektekens geleerd. De eerste proef op Baby Brown vond 348 notenkoppen. Na het bijstellen van de muziekregels op dit ontwikkelstuk komen 81 van de 81 maten overeen op geschreven toonhoogte, inzet, duur en maatlengte. Op andere pagina’s zijn losse tekenlabels gecontroleerd. Een volledige partituur uit een nieuw tekenpadbestand is nog niet op dezelfde manier bewezen. D35 vereiste ook de juiste maattelling op alle vectorproefbestanden. Hierdoor blijft de tekenpadlezer een afzonderlijk meetprogramma. [Vormenproef en vergelijking per maat](tekenpaden/D37-tekenpadproef.md)
