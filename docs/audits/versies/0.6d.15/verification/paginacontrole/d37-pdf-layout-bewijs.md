# Voorcontrole van bladmuziek-PDF's

De voorcontrole zoekt naar tekenpaden en gelijkmatig verdeelde lijnen. Op scans zoekt zij dezelfde lijnpatronen in een gerenderde afbeelding, met een kleine correctie voor scheefstand. Zij schat hoeveel balken zij vindt. Een mogelijke TAB-balk in een scan vraagt extra aanwijzing uit de tekst van de PDF. De voorcontrole geeft geen oordeel over toonhoogte, duur of maatsoort.

## Afstellen op de bronmap

Vijftien handgetelde pagina's uit elf PDF’s in `Bladmuziek` zijn gebruikt om de minimale horizontale lijnsterkte te kiezen. Alle drie proeven onderscheiden op deze pagina's muziek van de vier omslagen of blanco scans.

| Minimale lijnsterkte | Exacte telling balken | Totale absolute afwijking |
|---:|---:|---:|
| 0,30 | 9 van 15 | 27 |
| 0,38 | 13 van 15 | 22 |
| 0,46 | 13 van 15 | 24 |

De gekozen waarde is 0,38. Opnieuw meten met de vastgelegde code gaf 15 van de 15 juiste paginalabels en 13 van de 15 exacte balkentellingen. [Proeven per drempel](d37-pdf-layout-dev2.json) · [Afgestelde code opnieuw op de bronset](d37-pdf-layout-dev-locked.json)

## Proef op vijf andere PDF's

Vijf bestanden zijn vooraf apart gehouden. De SHA-256 van de geteste code is `804f9c9d1f7e2542c6399bbb4b80b675848c1ca54ba4cc52921ab89ffd81a1b8`. De bronbalken zijn op de gerenderde pagina's door een tweede lezer geteld. Na een aanvullende proef is de classificatie hieronder herhaald met de definitieve code.

| Bron | Pagina | Balken in de bron | Balken gevonden | Uitslag |
|---|---:|---:|---:|---|
| Aurora | 1 | 9 | 5 | Muziek gevonden |
| Debussy, Prélude à l'après-midi d'un faune, fluiten | 1 | 10 | 9 | Muziek gevonden |
| Debussy, La fille aux cheveux de lin | 1 | 10 | 10 | Muziek gevonden |
| At the Shrine of the Rose | 1 | 9 | 3 | Muziek gevonden |
| Paganini, Carnevale di Venezia | 1 | 0 | 0 | Geen balken aangetroffen |
| Paganini, Carnevale di Venezia | 2 | 10 | 0 | Onzeker |
| Paganini, Carnevale di Venezia | 3 | 10 | 8 | Muziek gevonden |
| Paganini, Carnevale di Venezia | 4 | 0 | 0 | Geen balken aangetroffen |

Op de acht pagina's zijn zeven paginalabels juist en blijft één uitslag onzeker. De telling komt op drie pagina's overeen met de bron, waaronder beide omslagen. Een onzekere pagina blijft beschikbaar voor herkenning. De meting liep lokaal in Node en kostte 89 tot 1.117 ms per pagina. [Muziekpagina’s](d37-pdf-layout-holdout.json) · [Pagina's met omslagen](d37-pdf-layout-holdout-cover.json)

## Aanvullende proef op Paganini, pagina 5 en 6

Tijdens de controle van het volledige paginavoorstel bleken pagina 5 en 6 allebei tien duidelijk zichtbare notenbalken voor soloviool te bevatten. De eerste versie vond respectievelijk 24 en 23 lange lijnen, maar herkende geen volledig balkpatroon en meldde op beide pagina’s dat zij geen muziek vond.

De voorcontrole gebruikt lange lijnpatronen nu ook als onzekerheidssignaal. Beide pagina’s worden als **onzeker** aangeduid en blijven beschikbaar voor herkenning. De 15 bronsetproeven en de acht eerder apart gehouden pagina's geven dezelfde uitkomsten na deze wijziging. Deze twee aanvullende pagina's zijn gebruikt om de fout te vinden en tellen apart. [Eerste meting](d37-pdf-layout-missed.json) · [Hertest](d37-pdf-layout-missed-na.json)
