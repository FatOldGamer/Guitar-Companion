# Guitarist Companion 0.6c.0

Variant C gebruikt het bronarchief van 0.5.30 en het derde UI/UX-rapport. De bestanden voor deze variant staan samen met de broncode, de portable Windows-app en de testresultaten.

## Werken in variant C

- **Beginnen.** Muziek zoeken, Bestand openen, Nieuw leeg blad en Voorbeeld proberen hebben een benoemde ingang. De laatste vijf projecten staan bij de startroutes. Het lege blad blijft direct bewerkbaar.
- **Een opdracht kiezen.** Boven het lint staan de partij en het bewerkbereik. Klik op het bereik om het terug te vinden. Ook een onbeschikbare knop kan toetsenbordfocus krijgen. De uitlegregel zegt welke selectie de knop nodig heeft. Akkoorden en Uitdrukking hebben een doorzoekbare lijst naast het raster.
- **Akkoorden.** Bereik, Greepvoorkeur, Vergelijken en Toepassen zijn herkenbare stappen. Kaarten toont de gekozen muziek en vertelt op welke inzetten het voorstel werkt. Bij het vergelijken kun je de gekozen oplossing controleren voordat je haar toepast.
- **Bewerken en herstellen.** Formulieren gebruiken benoemde knoppen. Enter bevestigt invoervelden en Escape sluit het formulier. Bij maatsoort staat het bereik op Toepassen en geeft de terugmelding de oude en nieuwe maatsoort. De geschiedenis toont maximaal tien benoemde stappen. Delete en Backspace verwijderen noten. Op TAB blijft 0 de open snaar.
- **Oefenen en mengen.** Het transport heeft zijn vaste plaats aan de onderkant. De oefenband toont het gekozen bereik, tempo, aftellen, herhalingen en meeluisteren. Per partij zijn demping, solo en volume bereikbaar.
- **Blad en uitvoer.** De laagknoppen en Structuur staan bij het blad. Leesbaarheid heeft drie voorinstellingen voor noten en TAB. Het grote voorbeeld geeft de papieren pagina meer ruimte. Exporteren toont de gekozen partij, het paginabereik en een PDF-voorvertoning voordat het bestand wordt opgeslagen.
- **Bestanden en herstel.** Bij annuleren blijft het open muziekstuk beschikbaar. Opnieuw proberen onthoudt de geselecteerde PDF-pagina’s. Bij sluiten met wijzigingen is Opslaan en sluiten beschikbaar.

## Reikwijdte

De draagbare app heeft een eigen gebruikersprofiel en gebruikt het bestaande muziekbestandsformaat. Het venster toont 0.6c.0. In de bouwmetadata staat de prereleaseversie `0.6.0-c.0`.

De taakproeven met acht gitaristen, NVDA en leesbaarheid op fysieke afstand vragen deelnemers. De lintvolgorde blijft daarom volgens de bestaande rangschikking, zoals het rapport adviseert vóór een kaartsortering. Een volledige hertekening van alle afgebeelde pictogrammen en een toetsenbordalternatief voor elke specialistische sleepactie vallen buiten de uitgevoerde wijzigingen.

## Geteste routes

Alle 797 Node-regressietests slaagden. De gebundelde Windows-app doorliep zeven werkruimtescenario’s en vijf scenario’s voor zoeken, inladen en exporteren.

- De werkruimteproef controleert de startkeuzes, de reden bij een onbeschikbare knop, zoeken naar een crescendo, maatsoort met Enter en herstel uit de geschiedenis. Big Butter and Egg Man blijft met vier partijen zichtbaar bij een lintwissel en bij opmaak. De lade is getest op 800 px.
- De exportproef controleert een gekozen trompetpartij, alleen pagina 2, een liggend blad en identieke PDF-bytes in voorvertoning en bestand. Vier losse PDF’s en de afzonderlijke trombone-export naar MIDI en MusicXML zijn ook getest. De bronproef gebruikt een vaste catalogus en simuleert een herkenningsfout.
- Kaarten is getest met Weary Blues, inclusief alle 110 maten, greepwijziging binnen een bereik en een voorvertoonde walkdown. De oefenproef gebruikt vier partijen van Dans les rues d’Antibes, inclusief vier rondes op 70 procent en bediening van de mixer tijdens het afspelen. De microfoonweigering is gesimuleerd. Fysieke microfooninput is een aparte praktijktest.
