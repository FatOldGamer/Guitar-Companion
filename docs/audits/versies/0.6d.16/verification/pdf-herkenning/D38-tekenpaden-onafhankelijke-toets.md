# D38 · PDF-herkenning aan tekenpaden

De D37-herkenner is opnieuw getoetst met dezelfde 40 vormsjablonen uit drie PDF’s in Bladmuziek. Er is niets aan de herkenner bijgesteld. De A4-toets bevat 130 complete, andere PDF’s met één partij. Baby Brown was eerder gebruikt bij het uitwerken van de herkenner en heeft daarom een eigen meting. If I could be with you is buiten de toets gelaten omdat het twee partijen heeft en het meetscript één doorlopende maatvolgorde verwacht.

Voor elk stuk is de herkenning afgerond voordat het referentieproject werd gelezen. De originele PDF en de eerder gecontroleerde Guitarist Companion-versie zijn geverifieerd met de SHA-256-waarden uit het originele publicatieregister. De maatvergelijking gebruikt het geschreven aantal tellen en voor iedere noot de inzet, duur en geschreven toonhoogte. Maten worden in bronvolgorde vergeleken. De telling blijft daardoor gevoelig voor een ontbrekende maat, zoals in de praktijk bij het bewerken en oefenen.

| Proef | Pagina’s | Resultaat |
| --- | ---: | --- |
| Baby Brown C met modulaties | 2 | 81 van 81 maten exact. Alle 348 noten en maatlengtes komen overeen. |
| Weary Blues C | 3 | 96 van 110 maten gevonden. 62 van 110 maten exact op dezelfde positie. |
| Hele A4-toets | 140 | Bij 53 van 130 stukken klopt het aantal maten. Geen compleet stuk is exact herkend. |

Weary Blues was het enige onafhankelijke stuk in de toets waarin alle pagina’s uit tekenpaden bestaan zonder tekstoperatoren. De overige 129 PDF’s bevatten tekstoperatoren. De tekenpadherkenner leest bij die andere bestanden geen noten. Hun resultaten geven de grens van deze proef aan. De bestaande tekst- en scanherkenning is een andere route.

## Waar Weary Blues afwijkt

- Pagina 1 bevat 50 maten, pagina 2 bevat 48 en pagina 3 bevat 12. De herkenner telt 50, 34 en 12. De originele tweede pagina opent bij maat 51, de derde bij maat 99. In de tweede pagina staat bij maat 79 een meermaatsrust voor 14 maten, tot en met maat 92. Het stuk springt in de herkenning over deze rustmaten heen. [Pagina 2](./weary-overview-2.png) · [Pagina 3](./weary-last-page.png)
- In maat 3 begint het stuk met een kwartnootakkoord C–F–A aan één stok. De routine herkent een kwartnoot voor de C en geeft voor de F en de A geen duur. [Eerste muzieksysteem](./weary-first-system.png)
- Beide lezingen bevatten 519 noten. Op volgorde klopt de geschreven toonhoogte op 517 posities en de duur op 425 posities. In maat 55 zet de herkenner een van de drie gelijktijdige hele noten vier tellen later, waardoor de maat acht tellen krijgt. Van de 94 duurverschillen missen er 89 een waarde en hebben er vijf een afwijkende waarde. [Maat 55](./weary-measure-55.png)

## Vrijgave

De D35-voorwaarde voor deze herkenningsroute blijft open. De Baby Brown-regressie slaagt, maar het onafhankelijke stuk met tekenpaden mist 14 maten en veel nootwaarden. Houd deze route als proef. De eerstvolgende ontwikkelgevallen zijn meermaatsrusten, gedeelde stokken en gelijktijdige hele noten. Gebruik aparte voorbeelden voor ontwikkeling en kies daarna nieuw toetsmateriaal.

De [volledige A4-meting](./holdout.json) bevat per bestand de herkomst, pagina’s en nootvergelijkingen. De [Baby Brown-meting](./baby.json) bevat de afzonderlijke regressie. De A4-meting is opnieuw te draaien met `scripts/audit-d38-vector.mjs`, met achtereenvolgens de map Bladmuziek, de map A4, het geverifieerde projectarchief en een uitvoerpad als argumenten.
