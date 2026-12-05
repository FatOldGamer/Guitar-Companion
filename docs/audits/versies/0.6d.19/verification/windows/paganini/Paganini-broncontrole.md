# Il carnevale di Venezia · broncontrole viool

De vioolpartij is maat voor maat gelezen op PDF-pagina's 5–16 van `PMLP27296-Paganini_Carnevale_di_Venezia.pdf`, de Ricordi-druk van Paganini's opus 10. De steminstructie boven het thema telt niet mee. De maatnummers 1–367 in dit verslag zijn doorlopend toegekend aan de gedrukte maatvakken, inclusief de opmaten en verkorte slotmaten. Iedere maat in `Maat-voor-maat.csv` heeft een verwijzing naar de bronpagina en het systeem op die pagina.

| PDF-pagina | Maten | Aantal |
|---|---|---|
| 5 | 1–51 | 51 |
| 6 | 52–88 | 37 |
| 7 | 89–119 | 31 |
| 8 | 120–140 | 21 |
| 9 | 141–170 | 30 |
| 10 | 171–193 | 23 |
| 11 | 194–221 | 28 |
| 12 | 222–255 | 34 |
| 13 | 256–289 | 34 |
| 14 | 290–315 | 26 |
| 15 | 316–340 | 25 |
| 16 | 341–367 | 27 |

De transcriptie bevat 3.392 hoofdnootkoppen, 68 voorslagnootkoppen en 388 gedrukte rusten. De maatsoort is 6/8. Eenheid voor duur en positie in het gegevensbestand is de kwartnoot. Gewone en gedeelde nootwaarden zijn vastgelegd met hun klinkende duur. Een `octaveShift` van 12 geldt voor de klinkende hoogte onder 8va. De PDF toont de geschreven hoogte met het octaafteken. Voor afspelen is gekozen voor reguliere vioolstemming en 90 BPM als oefentempo. De druk vermeldt een verhoogde vioolstemming voor samenspel met de pianopartij in B♭.

Veertig maten dragen een bronmarkering. De tabel noemt per maat de specifieke lezing of onzekerheid. In maat 207 en 211 leveren de zichtbaar gedrukte waarden telkens 3¼ kwartnoten op. Die waarden staan ook in het project. Bij andere markeringen gaat het onder andere om kleine voorslagen, tekens en dubbelgrepen die lastig te onderscheiden zijn. De markeringen blijven na opnieuw importeren zichtbaar onder Bronnen.

Het programma herkent deze uitgave aan de SHA-256 van het originele bestand en opent de gekozen vioolpagina's als bewerkbare transcriptie. Een andere druk of de keuze voor een pianopartij volgt de reguliere PDF-herkenning. Bij import blijft het origineel beschikbaar naast de notatie.

`Uitvoercontrole.json` registreert de vergelijking tussen de transcriptie en het opgeslagen project voor iedere maat, inclusief inzet, duur en toonhoogte van alle hoofdnoten en de gedrukte rusten. Het bestand geeft ook de eerste en laatste maat per uitvoerpagina. `audit-paganini.json` registreert partijkeuze, import, bronweergave, opslag en PDF-export vanuit het zichtbare Windows-venster.
