# Dvořák · oorsprong van de 20 partijen

Audiveris 5.11.0 schrijft zelf 20 partijen, P1–P20, naar de native MXL. De parser geeft exact dezelfde ID’s terug. De 20 zijn de unie van twee indelingen met ieder 14 zichtbare balken. Audiveris markeert de andere zes per systeem met `staff-details print-object="no"`, ook als die balk gedurende dat systeem stil is. De zes verborgen onderdelen bevatten op die pagina alleen opvulrusten. Guitarist Companion gebruikt dit zichtbaarheidssignaal momenteel niet voor broncontrole.

| PDF-pagina | Zichtbare bovenste zes | Zichtbare onderste acht | Maten |
| --- | --- | --- | --- |
| 120 | P7–P12 | P13–P20 | 1–7 |
| 121 | P7–P12 | P13–P20 | 8–16 |
| 122, Coda | P1–P6 | P13–P20 | 17–24 |
| 123 | P7–P12 | P13–P20 | 25–32 |

De rangvoorstellen zijn P1→P7, P2→P8, P3→P9, P4→P10, P5→P11 en P6→P12. Elk voorstel houdt dezelfde balkpositie en is consistent met de opgegeven onderlinge afstanden. De sleutels geven extra steun. Bij P5/P11 is de codasleutel F4 ook buiten de coda aanwezig, maar Audiveris geeft voor P11 op PDF-pagina 120 C4. Het belangrijkste verschil voor afspelen betreft P3 en P5, met 51 en 57 coda-noten. P1, P2, P4 en P6 hebben daar zichtbare rusten. De rangkoppeling geeft een te verifiëren verklaring voor zes extra partijen. Rust- of naamovereenkomsten leveren geen bewijs voor dezelfde partij. [Meetbestand](./multi-page-dvorak/partijkoppeling-coda.json)

## Veilige uitwerking

Bewaar voor PDF-herkenning per systeem bronpagina, maatbereik, balkvolgorde, expliciete zichtbaarheid, sleutel en balkafstand. Bewaar ook het originele partij-ID en maak onderscheid tussen een zichtbare rust en een verborgen balk. Laat de app bij een begrensd wisselblok een voorstel naast de scan tonen. Als aanknopingspunten dienen stabiele balken vóór en na het blok, gelijk aantal en volgorde in het blok, vergelijkbare geometrie en verenigbare sleutels, transposities en instrumentinformatie. Voorstellen blijven optioneel. Bij dubbelzinnigheid blijft ieder onderdeel zelfstandig behouden. Gebruik het aantal noten en rusten alleen om te controleren of een voorgestelde koppeling iets zou overschrijven.

Na bevestiging moet de bewerking omkeerbaar zijn en iedere klinkende noot, bronpagina, inzet en duur behouden. Kies per maat de daadwerkelijk zichtbare bronbalk. Laat conflicten in maatklok, gelijktijdige zichtbaarheid, ontbrekende brongegevens, meerbalkpartijen of onverenigbare transposities afzonderlijk controleren. Pas bestaande MusicXML-import zonder herkenningsherkomst niet automatisch aan.

## Proeven voor implementatie

- **Dvořák uit de lokale bron.** Vóór bevestiging 20 partijen, 14 zichtbare balken per pagina en zes voorstellen voor maten 17–24. Na handmatige broncontrole en bevestiging 14 partijen, alle 32 maten die per pagina 7/9/8/8 blijven en alle 811 ruwe toon-events op dezelfde bronposities. Controleer daarnaast ritmewaarschuwingen, opnieuw openen, ongedaan maken en export.
- **Kleine synthetische MusicXML.** Vier systemen, twee stabiele ankers en een opgenomen blok van twee vervangen partij-ID’s. Encodeer voor elk alternatief expliciet `print-object` en staff-layout. Test dat één zichtbare volledige maat rust uit de juiste bron komt en de verborgen opvulrust geen noten overschrijft.
- **Tegenproeven.** Twee echte gelijknamige instrumenten die beurtelings rusten. Twee instrumenten die bewust verdwijnen bij een systeemwissel. Een piano met alleen een tijdelijk verborgen onderste balk. Een ambigue rangwissel, een ander instrument of een andere transpositie. Een bestand zonder zichtbaarheid of met een toon in een verborgen maat. Elk geval behoudt de oorspronkelijke partijen tot een bewuste keuze.
