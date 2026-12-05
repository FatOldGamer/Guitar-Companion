# Verwerking UI/UX-audit Guitarist Companion 0.6c.0

De onafhankelijke audit van 30 november 2026 onderzocht de Windows-app en de broncode aan de hand van een nieuw leeg blad en **Big Butter and Egg Man**. De 24 bevindingen vallen samen rond drie problemen. Losse vensters hadden afwijkende opmaak. Opdrachten en de bijbehorende selecties waren moeilijk te ontdekken. Muzikale uitleg stond te ver van de passage waarop zij betrekking had.

Versie **0.6c.1** gebruikt variant C als basis. De bestaande indeling met één muziekwerkruimte bepaalt waar nieuwe bediening verschijnt. De lijst met namen is de eerste instelling voor een nieuw profiel. Wie de compacte bediening verkiest, kan voor alle linten overschakelen naar Raster. Het analysegereedschap is een optionele schermlaag. De theorie volgt de geschreven partij en de aanwezige maat-, toonsoort- en akkoordinformatie. Bij een transponerend instrument blijft de klank bij het beluisteren op klinkende toonhoogte.

## Bevindingen en verwerking

| ID | Bevinding | Verwerking |
| --- | --- | --- |
| K1 | Overlap in losse vensters | Hoofd- en gereedschapsvensters gebruiken dezelfde stijlen en lintopmaak. Losse vensters hebben lokaal zoeken, uitleg, focus en terugzetten in het bijbehorende lint. |
| H1 | Iconen te moeilijk te ontdekken | Lijst met korte namen en benoemde groepen als begininstelling, met een onthouden keuze voor compact Raster. Veelgebruikte opdrachten staan vooraan. Specialistische opdrachten staan onder Meer. |
| H2 | Onbeschikbare opdrachten zonder uitleg | De vaste regel noemt het bewerkbereik en de reden. Uitleg werkt met muis en toetsenbord. Waar passend kan de gebruiker direct naar het blad terug. |
| H3 | Weinig ondersteuning bij een nieuw blad | Nieuw blad vraagt naar instrument, sleutel, toonsoort, maatsoort, tempo, aantal maten en bij gitaar naar stemming. Het eerste voorbeeld gebruikt C, Am, F en G7. Het jazzvoorbeeld blijft beschikbaar. |
| H4 | Dezelfde theorietaal voor iedereen | Beginner, Gevorderd en Expert beïnvloeden de uitleg bij het blad en in de theoriewerkbank. De keuze wordt onthouden en de uitleg bevat een woordenlijst. |
| H5 | Geen theorie bij het stuk | Analyse op het blad toont trapcijfers, geschreven toonsoortwisselingen, tussendominanten en mogelijke slotbewegingen. Wat is dit? koppelt de uitleg en luistervoorbeelden aan een noot, akkoord of maat. Gitaarvoorbeeld in maat 3 van Big Butter and Egg Man. G7 leidt naar C7 en krijgt in F de aanduiding V7/V. |
| H6 | Theorie alleen bij gitaar | Analyse en toepasbare theoriegereedschappen zijn ook bereikbaar bij melodiepartijen. Gitaargebonden grepen en technieken houden hun eigen voorwaarden. Bij slagwerk beschrijft de uitleg de maat en tel. |
| H7 | Kleine tekst en weinig contrast | Grotere labels bij veelgebruikte bediening, sterker contrast bij hulptekst, zichtbare focus en actieve selectievelden. Schaal van 100% tot 150% en keuze uit Licht, Donker en Hoog contrast. Grotere bladleesbaarheid schaalt ook de akkoorddiagrammen. |
| M1 | Tekst bij Noten | Tekst en markeringen staan bij Maten. |
| M2 | Context verdwijnt bij scrollen | Vaste kop met selectie, zoeken en uitleg, vaste acties bij formulieren en onthouden uitklapstanden. |
| M3 | Letterlijk zoeken in één modus | Zoekveld in Lijst én Raster, Ctrl+K, synoniemen en herkenning van kleine typefouten zoals ‘cresendo’. |
| M4 | Oefenen verkleint het blad | Zijwaarts geopend paneel boven het transport. De bladhoogte blijft gelijk. Escape sluit het paneel en geeft de focus terug. |
| M5 | Theorie onder aan het Akkoorden-lint | De theoriewerkbank krijgt een eigen taakweergave naast de muziek, met invoer bovenaan en vaste acties. |
| M6 | Akkoordschema wijkt visueel af | Zelfde werkruimteopmaak, directe keuze van de toonsoort en trapcijfers en grepen bij het voorbeeld. |
| M7 | Weergave bevat alleen vensters | Interfaceschaal en thema staan naast het vensterbeheer. |
| M8 | Geen sneltoetsenhulp | F1 opent het overzicht en drie luistervoorbeelden. De oefengroep heet Metronoom, aftellen en meeluisteren. |
| M9 | Beginnen op een leeg blad | Het blad geeft een actie voor de eerste noot op tel 1 en toont de relevante toetsen. |
| M10 | Nootwaarden en versieringen zonder naam | De lijst toont korte namen. De hulp laat verschillen horen tussen nootwaarden, staccato, tenuto en triller. |
| M11 | Maat toevoegen en verwijderen naast elkaar | Afzonderlijke groepen. Verwijderen krijgt een herkenbare waarschuwingskleur en is onbeschikbaar als alle maten zijn gekozen. |
| L1 | Inconsistente woorden en enkelvoud | ‘Opslaan’ is de vaste actie. Aantallen onderscheiden noten, akkoordwisselingen en inzetten. De terminologie van telwaarden is gecorrigeerd. |
| L2 | Dubbele ingang Start en Muziek | Muziek in de zijbalk is de ingang. Op het lege blad zijn de startkeuzes direct zichtbaar. |
| L3 | Zelfde pictogram voor Partijen en Structuur | Partijen beheren heeft een eigen pictogram. Het partijniveau gebruikt pictogrammen voor dempen, solo en volume. |
| L4 | Lange ongegroepeerde instrumentlijst | Categorieën, zoeken en favorieten bij het kiezen van een instrument. |
| L5 | Mogelijk exportvenster bij bestand openen | De mapknop is opnieuw getest. Zij opende de bestandskeuze en toonde geen exportdialoog. De oorspronkelijke melding is niet gereproduceerd. |

Ook het voorbeeld in **Kaarten** is gecontroleerd. De volledige notenbalk en TAB zijn bereikbaar, zo nodig door in het voorbeeld te scrollen. De vier stappen en de bevestiging met het maatbereik blijven beschikbaar.

## Reikwijdte van verificatie

De tests gebruiken een eigen Windows-profiel en testbestanden. De tests voor zoeken gebruiken een vaste catalogus en een gesimuleerde PDF-herkenningsfout. Een gebruikstest met gitaristen en een proef met schermlezer of aanraakbediening zijn niet uitgevoerd. De analyse toont afleidbare functies binnen de genoteerde toonsoort. Vrije analyse van ongeschreven modulaties, motieven en genres valt daarbuiten. De taal van de bediening blijft Nederlands.

Het voorkeursniveau voor theorie geldt voor de app als geheel. Meer uitleg kan per selectie worden geopend. De schriftgroottes zijn voor veelgebruikte bediening verhoogd. De schaalinstelling is ook beschikbaar in de losse vensters.

## Resultaten

Alle 806 codetests zijn geslaagd, inclusief de repertoireproeven met Dans les rues d’Antibes en Did you mean it. De Windows-versie doorliep 30 scenario’s voor de werkruimte, nieuw blad, oefenen, import, export, vensters en theorie. De tests voor de drie losse vensters en muziektheorie startten het daadwerkelijke portable bestand. De pakketcontrole heeft de integriteit van 315 gebundelde bestanden vastgesteld. De testresultaten en enkele schermbeelden staan in de map verification.
