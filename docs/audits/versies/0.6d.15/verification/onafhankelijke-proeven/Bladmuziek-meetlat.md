# Bladmuziek · onafhankelijke proefset

De map bevat 36 PDF-bestanden en 34 unieke bronnen na controle op identieke inhoud. Samen tellen de unieke bronnen 1.573 pagina’s. De inventaris vermeldt welke stukken zijn geïnventariseerd, gebruikt voor de kalibratie en apart gehouden voor een proef. [Corpusinventaris](corpus-inventaris.json)

De vier partijen in de tabel komen uit aparte documenten. Deze titels stonden buiten de eerdere D35-nulmeting en buiten de gekozen kalibratiepagina’s voor de herkenning van notenbalken. Voor elk stuk is de eerste muziekpagina afgebeeld en nagelezen. De bron-PDF’s zijn tijdens de proeven ongewijzigd gebleven.

| Eerste muziekpagina | Bronbalken | Gedrukte maatsoort | Herkende systemen | Herkende openingsmaatsoort | Exacte maten | Exacte gebeurtenissen |
|---|---:|---|---:|---|---:|---:|
| Aurora, 1 | 9 × 1 | 6/8 | 9 | 6/8 | 0/1 | 0/3 |
| Prélude à l’après-midi d’un faune, 1 | 5 × 2 | 9/8 | 4 | ontbreekt | 0/3 | 6/31 |
| La fille aux cheveux de lin, 1 | 5 × 2 | 3/4 | 5 | 3/4 | 2/4 | 36/41 |
| At the Shrine of the Rose, 1 | 9 × 1 | 2/4 | 9 | 2/4 | 2/4 | 9/15 |
| **Totaal** | | | | | **4/12** | **51/90** |

De tabel meet de ruwe MusicXML-uitvoer van de verpakte Guitarist Companion 0.6d.14. De handmatige notencontrole beslaat de twaalf gelabelde openingsmaten. Dezelfde herkenningsbestanden zijn daarna door de importcode van de exacte Git-tag `v0.6d.14` en door de nieuwe importcode gelezen. Vervolgens zijn de vier oorspronkelijke PDF’s met dezelfde paginakeuze opnieuw door de verpakte 0.6d.15 herkend. De SHA-256 van iedere bron was gelijk in beide proeven.

| Stuk | Projectimport 0.6d.14 | Projectimport 0.6d.15 |
|---|---|---|
| Aurora | Geweigerd wegens ongeldige fraseringsboog | 74 maten bewerkbaar |
| Prélude | 16 maten bewerkbaar | 16 maten bewerkbaar |
| La fille | 18 maten bewerkbaar | 18 maten bewerkbaar |
| Shrine | Geweigerd wegens ongeldige fraseringsboog | 132 maten bewerkbaar |

De maatuitkomsten in deze tabel beschrijven de herkenner. De afgewezen XML gebruikt geldige boognummers tot 7 in Aurora en tot 9 in Shrine. Na herstel zijn er in die stukken respectievelijk 28 en 34 controlematen met muzikale twijfelpunten. De muzikale XML-inhoud van beide runs komt overeen. De herkomstvelden verschillen per run en één tenutoteken in Aurora staat op een iets andere verticale positie. De proef voor toonhoogte en ritme geeft in beide versies 4 van 12 exacte maten en 51 van 90 exacte gebeurtenissen.

Een noot of rust telt als exact bij dezelfde partijbalk, inzet, duur en geschreven toonhoogte. Voor een exacte maat moeten bovendien alle gebeurtenissen en de werkelijke maatduur overeenkomen. Een rustgroep moet ook de juiste groepslengte dragen. Gebonden notenkoppen worden als gedrukte gebeurtenissen beoordeeld. De vergelijking volgt de geschreven maatvolgorde. Als de herkenner een maatstreep mist, kunnen latere noten daardoor in een andere maat terechtkomen.

- Bij **Aurora** komt de driedelige opmaat op de juiste toonhoogtes uit. De herkenner maakt er drie achtsten van en neemt de eerste drie noten van de volgende maat in dezelfde maat op.
- Bij **Prélude** ontbreekt de gedrukte 9/8 aan het begin. De eerste maatsoort die de herkenner vastlegt is de latere 6/8. Op de eerste twee maten worden de triolen niet onderscheiden.
- Bij **La fille** kloppen de tweede en vierde maat volledig. In maat 3 zijn de twee onderste tonen correct, maar elk een kwart te kort.
- Bij **Shrine** komt in de openingsrust wel een rust terecht. De twee maten van de gedrukte rustgroep worden als één maat behandeld. De korte beginrust van maat 3 is eveneens verdwenen.

[Bronlabels](bronlabels.json) · [Maatvergelijking 0.6d.14](vergelijking-nulmeting.json) · [Maatvergelijking 0.6d.15](vergelijking-kandidaat.json) · [XML-inhoud](inhoudsvergelijking-musicxml.json) · [Projectimport 0.6d.14](import-nulmeting.json) · [Projectimport 0.6d.15](import-kandidaat.json)

## Ongeziene omslagen

Paganini’s *Il carnevale di Venezia* heeft een eerste omslag op pagina 1 en een tweede omslag op pagina 4. Pagina’s 2 en 3 bevatten elk vijf pianorijen met twee balken per rij. De eerste muziekpagina is 2. De notenbalkdetector was bevroren voordat de handmatige paginalabels werden doorgegeven.

Op pagina 2 staan 27 geschreven maten inclusief de opmaat en de maten van de finale. De telling per rij is 6 + 6 + 5 + 5 + 5. Met 0.6d.14 levert het uitsluitend selecteren van de omslag geen bewerkbare partituur op. Het selecteren van pagina 2 levert 10 maten in twee systemen op. [Nulmeting per pagina](import-omslag-nulmeting.json)

[Omslag p1](pages/carnaval-01.png) · [Muziek p2](pages/carnaval-02.png) · [Muziek p3](pages/carnaval-03.png) · [Omslag p4](pages/carnaval-04.png)

## Aanvullende passage uit een bekend document

*Am I Wasting My Time On You* werd eerder voor de openingspagina met piccolopartij in Des gebruikt. De digitaal gegraveerde piccolopartij in C op pagina 2 is apart nagelezen. Grafische vormen uit die pagina zijn gebruikt voor de vectorproef. Deze passage telt daarom niet mee als onbekend stuk. In de nulmeting is elk van de drie volledige maten in de passage exact. In de opmaat voegt de herkenner een achtste rust in. De oorspronkelijke import opent in totaal 59 maten. [Aanvullende bronlabels](aanvullende-bronlabels.json) · [Vergelijking](vergelijking-aanvullend.json)

## Proefpagina’s voor grote bestanden

De verpakte herkenner van 0.6d.14 is lokaal uitgevoerd op afzonderlijke pagina’s uit twee bestanden boven de oude grens van 20 MiB. De originele pagina’s en hun tijdelijke éénpagina-PDF’s leveren op 120 dpi dezelfde pixels op. De huidige importcode is gebruikt om de herkende MusicXML te openen.

| Bron | PDF-pagina | Handmatig geteld | Uitkomst |
|---|---:|---|---|
| Dvořák, Symfonie nr. 8 | 120 | Eén systeem met 14 notenbalken en 7 maten | 14 partijen, 14 balken en 7 maten als bewerkbaar concept |
| Paganini, Vioolconcert nr. 1 | 2 | Eén systeem met 23 muziekbalken en één extra gemarkeerde lege balk, 5 maten | Audiveris kon de pagina niet afronden |
| Paganini, Vioolconcert nr. 1 | 200 | Eén orkestsysteem, 5 maten | Audiveris kon de pagina niet afronden |

[Gelijke pixels](large-pages/beeldbewijzen.json) · [Dvořák bewerkbaar](large-pages/dvorak-p120-geopend.json) · [Paganini p2](large-pages/run-paganini-p2/herkenning.json) · [Paganini p200](large-pages/run-paganini-p200/herkenning.json)
