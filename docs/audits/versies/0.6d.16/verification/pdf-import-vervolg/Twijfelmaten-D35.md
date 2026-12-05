# Twijfelmaten bij PDF-herkenning

## Wat de bestaande markeringen dekken

| Signaal | Wat de app kan vaststellen | Wat aanvullende begrenzing of bronlezing vraagt |
|---|---|---|
| Maatsoort en maatduur | De totale uitgeschreven tijd past niet in de herkende maatsoort. Een gewone nootduur kan afwijken van de expliciet herkende nootwaarde. Een losse noot van meer dan twee maten krijgt ook een signaal. | Een verkeerde maatsoort of een verkeerd ritme dat de maat toch vult. Tupletten, opmaten en onafhankelijke stemmen vragen eigen bewijs. |
| Toonhoogte | Een expliciet voorteken spreekt de ingelezen toonhoogte tegen. | Een verkeerde toon of octaaf waarbij de MusicXML intern klopt. Een akkoordvergelijking werkt met toonklassen en ziet een octaafverschil niet. |
| Akkoorden | Een akkoordinzet op een betrouwbaar gekoppelde PDF-plek botst met minstens twee tonen in een gelijktijdige greep. Een benaderde telpositie krijgt een eigen markering. | Akkoorden zonder betrouwbare maat- en telkoppeling, monodie en kortstondige niet-akkoordtonen. Muzikale afwijkingen kunnen bewust zijn. |
| Lege of ontbrekende stem | De herkenner levert een expliciete maatvullende rust met duur nul. Een ontbrekende XML-maat kan ook gemarkeerd worden als partijen eenduidig op bronpagina en maatlabel kunnen worden uitgelijnd. | Een normale maatvullende rust met positieve duur, een zwijgende partij en een maat die in alle herkende partijen ontbreekt. Die laatste valt alleen betrouwbaar vast te stellen met onafhankelijke broninformatie. |
| Fraseringsbogen | Ongeldige of dubbele booggegevens in de MusicXML krijgen een controlesignaal. | Een boog die intern geldig is maar op de verkeerde noot of plek staat. |

## Wat de meting betekent

De D35-vergelijking met tien eerder gecontroleerde stukken gebruikt dezelfde maatpositie. Zodra er een maat wegvalt of bijkomt, kunnen latere identieke maten daardoor als verschillend tellen. De aantallen onder ‘gemist’ meten in die gevallen de opvolging van positieverschillen. Een ontbrekende maat heeft bovendien geen herkenningsmaat waarop een markering kan staan. Het is daarom geen algemene maat voor de terugvindgraad van echte fouten.

Bij de handmatig gekoppelde ruwe *Baby Brown* wijken alle 81 bronmaten af. Negen hebben minstens één controlesignaal en 72 hebben geen signaal. Dat is 9 van 81 ruwe afwijkende maten met een markering. De toets bewijst niet dat de negen redenen precies naar de fout wijzen. Van de 81 afwijkingen zijn er 39 die uitsluitend een octaaf verschillen. Het brongecontroleerde eindresultaat moet afzonderlijk worden geteld.

Bij *Amazing Grace* komen de geschreven noten in alle 13 handmatig gekoppelde bronmaten overeen. De acht extra maten hebben alle acht een markering voor een rust met duur nul. Vier gekoppelde maten hebben eveneens een signaal. Dat is geen bruikbare terugvindgraad voor toonhoogtefouten, omdat in die 13 gekoppelde maten geen toonhoogtefout is geconstateerd. De bekende conflicten op maatlabels 6 en 8 worden getest met de exact geïdentificeerde PDF-uitgave en de gedrukte akkoorden per maatlabel. Na een verschuiving in de herkenning hoort dat signaal zowel bij de akkoordcontrole als bij de maatindeling.

Voor de scans uit Bladmuziek zijn vooral openingsmaatsoort, sleutels en aantallen maten per systeem onafhankelijk vastgelegd. Daarmee zijn afwijkingen in die kenmerken meetbaar. Voor algemene terugvindgraad is per bronmaat een onafhankelijke notenlezing, een controleerbare koppeling met de herkenningsmaat en een vooraf vastgelegde foutcategorie nodig. Meet correcte markeringen, onterechte markeringen, gemiste fouten en niet-koppelbare maten apart.

## Toegevoegd signaal in de vervolgbroncode

De app toont bij de eerste herkenningsmaat van de betrokken partij één extra aanwijzing wanneer de herkenner in geen enkele partij een expliciete maatsoort in de eerste acht maten gaf. De partij moet minstens vier maten met noten hebben waarvan minstens driekwart korter is dan de voorlopige maatduur. De beoordeling telt opmaten en stille maten niet mee. Bij een overvolle openingsmaat blijft alleen de al bestaande controle van kracht.

De aanwijzing vraagt de gebruiker maatsoort en ritme in de PDF te vergelijken. De muziekgegevens blijven gelijk. Voor meerstemmige herkenning kan de markering in iedere betrokken partij afzonderlijk worden bekeken.

| Onafhankelijk gecontroleerde bron | Gedrukt | Herkend voor en na | Controle vóór | Controle na |
|---|---|---|---|---|
| *Am I Wasting My Time*, p. 1 | 3/4 | 4/4 | Geen bij de opening | Maat 1 in de enige partij |
| *Chaconne*, p. 2 | 3/4 | 4/4 in drie partijen | Geen bij de opening | Maat 1 in alle drie herkende partijen |
| *Children’s Corner*, p. 1 | 4/4 | 4/4 | Geen bij de opening | Geen nieuwe markering |

De proef las de drie oorspronkelijke PDF's opnieuw en hergebruikte de gearchiveerde MusicXML-uitvoer van Audiveris om precies dezelfde invoer te vergelijken. De hashes van de bronbestanden en MusicXML kwamen met de audit overeen. Voor en na leverde een vergelijking van alle muziekgegevens, inclusief effectieve maatrasters per partij, dezelfde hash op. Deze proef meet de markering in de vervolgbroncode. De gepubliceerde 0.6d.16 Portable bevat deze vervolgwijziging nog niet.
