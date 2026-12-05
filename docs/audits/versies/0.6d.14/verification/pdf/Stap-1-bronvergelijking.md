# D35 stap 1 · PDF-import in 0.6c.5 en 0.6d.13

De vergelijking gebruikt de twee Git-versietags en is vastgelegd vóór een nieuwe implementatie van de import. Het gaat om verschillen die de herkenning of broncontrole beïnvloeden.

| Plek | Verschil sinds 0.6c.5 | Wat nog geldt |
| --- | --- | --- |
| `desktop/main.cjs` (`recognize`) en `desktop/omr-book.cjs` | Een volledige herkenning koppelt nu de werkelijke bronpagina’s uit het Audiveris-boek. De terugwinning van akkoorden geeft ook maatposities uit de bron terug. | Voor een PDF gaat de app eerst door Audiveris. De app heeft geen aparte herkenningsroute voor vectorpartituren of TAB. |
| `src/sources.mjs` (`parseMusicXml` en `importMusic`) | De parser markeert onder meer ontbrekende maten, te lange ritmes en maatvullende rusten zonder duur. Hij vergelijkt een expliciet voorteken met de ingelezen toonhoogte en de geschreven nootwaarde met de duur. Bronrechthoeken en akkoordcontrole zijn toegevoegd. | De signalen dekken een deel van de herkenningsfouten. De route leidt toonhoogte en maatindeling nog hoofdzakelijk af uit de uitvoer van Audiveris. |
| `src/verified-pdf.mjs` | De code is gelijk in beide tags. De twee bekende uitgaven en de twee herverpakte versies gebruiken dezelfde tabel. | De gecontroleerde noten worden geïdentificeerd op SHA-256, na de gewone herkenningsroute. Daardoor moeten onbewerkte en gecorrigeerde resultaten afzonderlijk worden gemeten. |
| `src/source-review.mjs` en `src/pdf-chord-review.mjs` | De controle kan een geldige bronrechthoek bij een maat tonen. `reviewRecognizedPdfChords` kan een afwijking tussen de gedrukte akkoorden en de klinkende noten aan de betreffende maat koppelen. | De lijst leest de bestaande controlevlaggen en gebruikt ook geschatte akkoordposities en zeer lange noten. Een zelfstandige vergelijking van bron-TAB, aantal maten per regel of octaven ontbreekt. |

De wijzigingen verbeteren de feedback en de koppeling met de bron. De maat-voor-maatproef bepaalt apart of de herkenning zelf verbetert.
