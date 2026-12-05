# Herkenningsproef Paganini

De geteste bron heet `PMLP27296-Paganini_Carnevale_di_Venezia.pdf`. Het bestand telt 16 pagina’s en heeft SHA-256 `a37756b8880998f727a126d024ab42fc0bc9b68b0437f7fbc5834e24deb3bcce`.

| Proef | Resultaat |
|---|---|
| Standaardherkenning op een kopie | Veertien pagina’s bereiken de volledige herkenningsstap. Audiveris verwerpt pagina 1 en 4. |
| Oude herstelroute met expliciete lijst van de veertien herkende pagina’s | Alle 34 exports krijgen dezelfde naam `score.mvtnull.mxl`. Alleen het laatste fragment op pagina 16 blijft over. De importer leest hieruit 11 maten en 84 noten. |
| Opnieuw exporteren vanuit een aparte kopie van het afgeronde boek | Met impliciete selectie van geldige pagina’s zijn alle 34 exports afzonderlijk bewaard. De app kan deze bestanden lezen. Samen bevatten ze 419 herkende maten, met 52 op pagina’s 2–3 en 367 op pagina’s 5–16. |
| Bronpagina’s 5–16 zonder automatische deelgrenzen bij inspringing | Eén MusicXML-bestand met 368 herkende maten en 2.634 ruwe nootevents. Audiveris verdeelt de ene gedrukte vioolbalk over zeven logische partijen. De variatiekoppen in de uitvoer verklaren deze verdeling. |
| Twee aparte piano-imports, zonder automatische deelgrenzen | Pagina 2 levert Piano in B♭ en pagina 3 Piano in A. Beide staan in 6/8 en leveren 26 bewerkbare maten. In de druk zijn het er 27 inclusief een losse opmaat. De app markeert dit verschil bij de eerste maat en signaleert ritmeproblemen in de betreffende partij. |

De nootwaarden en maatstrepen zijn afkomstig uit optische herkenning. De maat- en noottellingen meten de uitvoer. Een volledige muzikale validatie tegen de druk vergt een maat-voor-maatlezing.

De aparte piano-importen hebben per systeem de maatverdeling 5, 6, 5, 5 en 5. Het eerste gedrukte systeem telt zes maatvakken. In het resultaat voor pagina 2 ontbreekt de gedrukte achtste rust in de opmaat. In het resultaat voor pagina 3 staat die rust aan het begin van de eerste herkende maat. Pagina 2 geeft 191 herkende noten en pagina 3 geeft er 197. Dit zijn afzonderlijke transposities van de begeleiding.

Audiveris maakt voor een expliciete paginaselectie een tijdelijke lijst van delen. Bij de bestandsnaam zoekt de uitvoer het deelnummer in het vaste boek. De tijdelijke delen hebben daar geen nummer, waardoor dezelfde bestandsnaam wordt hergebruikt. [Paginaselectie in Audiveris](https://github.com/Audiveris/audiveris/blob/5.11.0/app/src/main/java/org/audiveris/omr/CLI.java#L851-L870) · [Deelnummer](https://github.com/Audiveris/audiveris/blob/5.11.0/app/src/main/java/org/audiveris/omr/score/Score.java#L292-L307)

- [Oude herstelroute](work/report.json)
- [Afzonderlijke exports](without-sheet-selection/report.json)
- [Doorlopende vioolherkenning](continuous/report.json)
- [Herimport en bronlinks in de app-code](native-renderer-proef.json)
