# Twijfelmaten na koppeling met de PDF

De proef leest drie bestaande Audiveris-archieven opnieuw met de actuele importcode. De originele PDF’s, MusicXML-bestanden en onafhankelijke bronlezingen zijn op SHA-256 gecontroleerd. De maatkoppeling ligt vooraf vast. Bronmaten worden daarom ook na een ingelaste rust of een voortijdige maatstreep met de juiste plek vergeleken. [Meting per maat en volledige hashes](maatkoppeling-0.6d.17.json)

| Onderdeel | Baby Brown, vóór broncorrectie | Amazing Grace, TAB meegelezen | Amazing Grace, TAB apart |
|---|---:|---:|---:|
| Bronmaten gekoppeld | 81 | 13 | 13 |
| Herkende maatlabels | 82 | 21 | 13 |
| Extra maatgrenzen of lege maten | 1 extra maatgrens | 8 extra lege maten | 0 |
| Structurele extra’s correct gemarkeerd | 0 | 8 | — |
| Bronmaten met exacte toonhoogte, inzet en nootduur | 0 | 13 | 13 |
| Foutieve inzetten of duren van klinkende noten | 42 | 0 | 0 |
| Juiste ritmemarkering bij die fouten | 8 | — | — |
| Octaaffouten op gelijk ritme | 39 | 0 | 0 |
| Juiste toonhoogtemarkering bij die fouten | 0 | — | — |
| Gedrukte akkoordwisselingen zonder correcte inzet in MusicXML | — | 6 | 2 |
| Ontbrekende inzetten gemarkeerd met het juiste bronmaatnummer | — | 0 | 2 |

## Baby Brown

De visueel gecontroleerde koppeling schrijft bronmaat 55 toe aan herkenningsmaten 54 en 55. Alle overige bronmaten hebben één label. De herkende noten komen bij alle 81 koppelingen overeen met de eerder vastgelegde ruwe herkenning. De onbedoelde grens midden in bronmaat 55 krijgt geen eigen signaal. De partijfragmenten zijn voor de vergelijking op hun vooraf vastgelegde maatlabels bijeengebracht.

De acht ritmemeldingen bij afwijkende klinkende noten horen bij bronmaten 9, 10, 17, 22, 33, 46, 54 en 59. In maat 42 zet de herkenner de noten op de juiste tellen, met de juiste duur en een octaaf te laag. MusicXML-partij P2, maatlabel 41, bevat daarnaast een extra achtste rust. De uitgeschreven maat duurt daardoor 4,5 kwarttellen in plaats van 4. Dat onderbouwt de ritmemelding in die maat. Het octaafverschil krijgt geen eigen melding. De 42 maten met afwijkend nootritme tellen niet mee bij het beoordelen van de octaafmeldingen. Een oordeel over alle rustafwijkingen vergt een bredere vergelijking van de uitgeschreven rusten.

De gebruikelijke import herkent deze exacte uitgave en opent de eerder gecontroleerde brontranscriptie. Daarin kloppen toonhoogte, inzet en duur in 81 van 81 maten. De 17 aanwijzingen bij akkoorden staan bij bronmaten waar de telpositie van een gedrukt akkoord in die transcriptie expliciet is benaderd. Die aanwijzingen zijn dus geen valse waarschuwingen voor fouten in de klinkende noten.

## Amazing Grace

**TAB meegelezen.** Op de correct gekoppelde 13 maten zijn alle 39 toonhoogten, inzetten en duren exact. De extra lege maatlabels zijn 4, 5, 9, 10, 14, 15, 19 en 20. Alle acht krijgen terecht een melding over een maatvullende rust zonder duur. Het tweede partijspoor bevat geen noten. Vóór de aanpassing vergeleken vier akkoordmeldingen op het maatlabel van de herkenner. De paren bronmaat en herkenningslabel waren 4 en 6, 6 en 8, 8 en 12, 9 en 13. De aangepaste import toont een melding over het afwijkende aantal maten en laat de vier verschoven waarschuwingen weg. De zes werkelijk ontbrekende akkoordwisselingen zijn alleen met de onafhankelijke maatkoppeling vast te stellen. [Meting vóór de correctie van de verschoven waarschuwingen](maatkoppeling-meting.json)

**TAB apart.** De ene partij telt 13 maten met alle 39 verwachte tonen en de juiste 3/4. Van negen gedrukte akkoordwisselingen zijn zeven inzetten in MusicXML aanwezig. C bij maat 9 en G bij maat 13 ontbreken en krijgen in de actuele importcode elk een bronmelding. G bij maat 10 staat als inzet in MusicXML. De gewone weergave met alleen akkoordwisselingen laat die G weg omdat de laatst ingelezen inzet vóór maat 10 ook G is. Dat komt door de ontbrekende C in maat 9. De maat krijgt een daarop toegespitste bronmelding. De filtercontrole vindt die afhankelijkheid met dezelfde akkoordfilter als het notenblad.

## Grenzen en herhaling van de proef

Deze meting beslaat twee stukken met drie vastgelegde herkenningsuitkomsten. Voor het toetsen van de algemene doelwaarde van 95% zijn onafhankelijk gelabelde maatgrenzen, nootevents en akkoordwisselingen nodig, plus een bronkoppeling die dubbele, ontbrekende en gesplitste maten expliciet registreert. Een correcte vondst vereist zowel de juiste gekoppelde plek als de juiste foutcategorie. Terecht onzekere posities horen apart in de telling.

De proef gebruikte de gearchiveerde MusicXML en de authentieke bronbestanden. Het meetscript draait vanuit `.local/d40-audit` in de ontwikkelcheckout met de lokale proefarchieven en bewaart de controlehashes voor en na. [Offline meetscript](measure-source-alignment.mjs)

| Invoer | SHA-256 |
|---|---|
| Baby Brown C met modulaties.pdf | `8c2a527cb51ebc1a031c3bb738beddf71eaeecc496eb02996b10acd7e595472a` |
| baby-brown.mxl | `0a61f711ddca34d8c2d1a4f1dd820788c9c69901521ad91a6b60fb5c527b4519` |
| Historische koppeling Baby Brown | `f9c9fbf8948144094e7e89b0c06fd878c480ee3ede45fb3a01849cf6981f6369` |
| Amazing-Grace.pdf | `7111f5e06bb8e9fabbdc9b7d69e5d2118fc81009b3bb605e7940f6590160c702` |
| amazing-grace.mxl met TAB | `81eb0cd1f9604e047eb1acd9f5168ea4204d21bef51f9da6b6a83627f217d4d0` |
| amazing-separate-tab.mxl | `97852955692ac9feb6c849161b8b528f98119dd64c4fc9d4c0292c6f8547ade2` |
