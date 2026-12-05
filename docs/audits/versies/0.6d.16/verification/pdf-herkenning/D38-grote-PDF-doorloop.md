# D38 · PDF-herkenning over vier pagina’s

De zichtbare Windows-build van Guitarist Companion 0.6d.15 herkende pagina’s 120–123 rechtstreeks uit de originele scan van Dvořáks achtste symfonie. Het bestand bestaat uit 179 PDF-pagina’s en 27.662.209 bytes. De gekozen PDF-pagina’s dragen in het drukwerk de nummers 121–124. De proef liep 187,077 seconden door tot de melding dat de partijen konden worden ingelezen. De complete symfonie is niet door de herkenner gehaald.

| Controle | Uitkomst |
| --- | --- |
| Bronpagina’s in resultaat | 120, 121, 122 en 123 |
| Maten per pagina in origineel en MusicXML | 7, 9, 8 en 8 |
| Bewerkbaar project teruggelezen | 32 maten, 20 ingelezen partijen, waarvan 16 met noten |
| PDF van een ingelezen partij | Twee A4’s met maten 1–32. Beide pagina’s gerenderd en bekeken. |
| MIDI van dezelfde partij | 51 klinkende inzetten, één muziekspoor en één tempospoor |

Audiveris geeft het resultaat als gedeeltelijk wegens een ritmeprobleem. De import meldt verschillen in maatduur tussen stemmen. In het origineel staan op elke getoetste pagina 14 notenbalken. De native MusicXML bevat al 20 onderdelen en die indeling komt mee in het project. P1, P2, P4 en P6 bevatten over alle vier pagina’s uitsluitend rusten. P3 en P5 hebben alleen op PDF-pagina 122 bij de coda noten, terwijl de overige partijen op een of meer andere pagina’s spelen. Dat lokaliseert de extra onderdelen, maar geeft nog geen betrouwbare koppeling aan de bronbalken tussen pagina’s. De export blijft als herkenningsconcept gemarkeerd. [Noten per partij en bronpagina](./multi-page-dvorak/partijspreiding.json)

De herkenning liep in het verpakte programma via de bestaande test voor de native PDF-route. Het exportharnas opende het echte herkenningsresultaat met de reguliere importcode, sloeg een project op en las het terug, bouwde de MIDI met de reguliere exportcode en drukte de bladweergave via Electron af. Het exportharnas controleert deze stappen los van de knoppen in de werkruimte.

[Native herkenning](./multi-page-dvorak/herkenning.json) · [Maatstructuur](./multi-page-dvorak/structuur.json) · [Import- en exportcontrole](./multi-page-dvorak/import-en-uitvoer.json) · [PDF](./multi-page-dvorak/gekozen-partij.pdf) · [MIDI](./multi-page-dvorak/gekozen-partij.mid)
