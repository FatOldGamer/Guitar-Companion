# Guitarist Companion 0.6d.13

De punten D33 en D34 uit de bijgewerkte Word-audit van 2 december zijn verwerkt. De besluiten in D34 gelden voor het palet en de plaatsing van akkoordnamen en grepen.

## D34 B1 en D33 N1 · Goedgekeurd kleurenpalet

De geladen kleurrollen en vaste waarden tellen 44 kleuren in Licht, 51 in Donker en 47 in Hoog contrast. De drie thema’s delen samen 104 unieke waarden. De telling geldt voor de gedefinieerde kleurwaarden. Onder meer transparantie, beeldmateriaal en antialiasing brengen aanvullende pixelkleuren voort.

Het implementatieregister verantwoordt alle 6.080 toewijzingen. 4.309 concrete kleuren gebruiken nu de bijbehorende paletrol. 1.714 verwijzingen volgen hun bestaande context, zodat bijvoorbeeld de kleuren voor tonica, subdominant en dominant hun functie behouden. Voor 36 toewijzingen gebruikt de implementatie een leesbare combinatie uit hetzelfde palet. Dit betreft onder meer navigatie, de koppen bij uitvoergeschiedenis, de zoekfilters en de regel- en paginakeuze. 21 toewijzingen behoren tot expliciete afdrukregels.

De schermproef bezoekt in beide versies dezelfde venstertoestanden en leest per gerenderd element de berekende CSS-kleur. Het rapport onderscheidt een bevestigde doelkleur, een zichtbaar element met een andere uiteindelijke kleur en een toewijzing zonder geraakt schermelement in de doorlopen toestanden. Een andere uiteindelijke kleur kan het gevolg zijn van een specifiekere CSS-regel. De schermmeting toetst in de portable ook de volledige set goedgekeurde kleurrollen per thema.

In 171 venstertoestanden zijn 777 van de 3.614 eerder onbevestigde toewijzingen op een zichtbaar element bemonsterd. Voor 2837 toewijzingen bereikte de proef geen zichtbaar element. De vergelijking vond geen nieuw of verslechterd contrastprobleem in de onderzochte elementen.

[Implementatieregister](kleuren-implementatie.json) · [Kleurmeting en afwijkingen](kleurdelta.json) · [Beelden per thema](kleurvergelijking/index.html)

## D34 B2 en D33 N3–N4 · Akkoordnamen en grepen

**Alleen bij wisselingen** staat standaard aan. Het eerste akkoord blijft zichtbaar. In **Akkoorden** en **Bladstijl en akkoordnotatie** staan bij dezelfde instelling drie extra keuzes die standaard uit staan:

- **Elke maat** toont de geldende greep aan het begin van de maat. Begin van regel en pagina zijn dan inbegrepen.
- **Begin van elke regel** toont de geldende greep op de eerste maat van elke muziekregel.
- **Begin van elke pagina** toont de geldende greep op de eerste maat van elke pagina.

De opties werken voor naam en greep samen. Uitschakelen van **Alleen bij wisselingen** toont alle akkoordaanzetten. De opgeslagen uitzonderingen komen terug zodra de hoofdinstelling weer aan staat. De keuzes volgen de werkelijk berekende regel- en pagina-indeling. Een extra label maakt geen extra akkoordaanzet in de muziek.

De proef gebruikt 24 maten op twee pagina’s met regels vanaf maat 1, 5, 9, 13, 17 en 21. Alle vijf combinaties zijn gecontroleerd in de app en in afzonderlijke PDF's. De proef controleert ook de zichtbare keuzevakken aan beide kanten, het contrast van de uitgeschakelde tekst en bewaren en heropenen. [Akkoordopties en export](windows/d32-chords/audit-d32-chords.json) · [Akkoorden met keuzevakken](windows/d32-chords/d34-akkoorden-zichtbare-keuzes.png)

## D33 N2 · Smalle panelen en grotere weergave

De proef van **Meer gereedschap**, de nieuwe akkoordopties en de linkernavigatie meet woorden en besturingstekst in negen combinaties van 280, 320 en 360 px bij 100%, 125% en 150% schaal. De vorige versie brak bij 280 px en 150% twaalf woorden middenin af. In de nieuwe meting zijn de woorden intact. De proef toetst ook afgesneden tekst, overlapping en horizontale schuifbalken.

[Beeldparen op 1.424 × 921](n2-vergelijking/index.html) · [Negen paneelmetingen](windows/d31-layout/d31-opmaak.json)

## D33 N5 · Uitleg bij akkoorden

De kaart volgt het thema voor tekst, fretposities, tooninfo en greepdetails. **Tonen**, het maatlabel, het aantal klinkende noten en de uitleg bij de te kiezen akkoordnamen zijn meegenomen. De test meet zowel het eerste venster als de geopende toondetails na keuze van een akkoordnaam.

De laagste gemeten contrastverhoudingen zijn 5,41 : 1 in Licht, 6,07 : 1 in Donker en 8,52 : 1 in Hoog contrast.

[Contrastmeting in drie thema’s](windows/d33-leesbaarheid/d33-leesbaarheid.json) · [Beelden voor en na](kleurvergelijking/index.html)

## Opmaakcijfers uit D31

De eerdere cijfers zijn herleidbaar naar twee bronversies met per waarde de bijbehorende vindplaatsen. Over alle CSS-bestanden daalden de verschillende lettergroottes van 60 naar 26, de verschillende hoekwaarden van 29 naar 13 en de media-expressies van 34 naar 13. Bij de media-expressies is witruimte genegeerd. De optelsom van de bestanden telt waarden die in verschillende bestanden voorkomen elk opnieuw.

[Onafhankelijke hertelling](d31-unieke-stijlwaarden.json)

## Verificatie van de portable

De 1.012 codetests zijn geslaagd. Het Windows-manifest controleert vóór en na de proeven de SHA-256 van het uitvoerbare bestand in de centrale uitgavemap. Het bewijs omvat dertien zichtbare Windows-routes, waaronder de vijftien repertoireproeven en zestien genrewissels. De zoekroute gebruikt een vaste testcatalogus. De afdrukproef op twee A4’s bevat 24 maten en de laatste TAB. De geteste zoomfactoren zijn door het venster ingesteld.

[Windows-manifest](windows/step0-portable-manifest.json) · [Uitvoerproef](windows/harmony/pdf-eerste-laatste.json) · [Codetests](codecontrole.log) · [Herkomst audit en vorige uitgave](auditherkomst.json)
