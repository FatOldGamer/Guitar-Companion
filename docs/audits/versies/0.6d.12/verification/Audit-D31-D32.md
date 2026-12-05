# Guitarist Companion 0.6d.12 · D31 en D32

De actuele Word-audit, Opdracht 14 en Aanvulling 3 zijn samen verwerkt. De portable bevat de opmaak- en gebruikscorrecties. Het kleurplan is een apart voorstel.

## A · Eerst meten in de bestaande app

De renderer is uit de gepubliceerde 0.6d.11-opmaak bevroren vóór de opmaakwijzigingen. Chromium rapporteerde stijldekking op de negen bestaande routes en de 15 repertoireproeven. De aanvullende rondgang omvat ook Theorie, beide bibliotheken, EQ, Bladstijl met Uitleg open en Meer gereedschap in Akkoorden. Het register bevat 205 onderscheiden venstertoestanden en 158 overgangstoestanden. Per declaratie staan bestand, regel, selector, kleur en venster vermeld. Van de 1.026 waargenomen combinaties kwamen er 52 alleen tijdens een overgang voor.

Het register bevat 1.026 waargenomen declaratie-kleurcombinaties, 851 nog niet waargenomen combinaties, 498 indirecte en 10 zonder betrouwbare bronkoppeling. Het verwijdervoorstel markeert 842 declaraties waarvan bereikbaarheid verder kan worden uitgesloten. Als die declaraties en hun uitsluitend daarvoor gebruikte definities kunnen vervallen, gaat het om 82 unieke waarden in de broninventaris. Deze schatting hangt af van de genoemde zeldzame of voorwaardelijke toestanden. De portable verwijdert in deze stap uitsluitend de geïsoleerde, ongebruikte opmaakselector `.progression-note-value`.

[Regeldekking](css-dekking/css-coverage.json) · [Voorwaardelijk verwijdervoorstel](css-dekking/CSS-verwijdervoorstel.md) · [Gelijke kleurvergelijkingen](kleurenblad/beelden/index.html)

## B · Doelpalet per rol

Het plan kent eerst een budget toe per functie, eigenschap en thema. De toewijzing vermeldt de oorspronkelijke kleur, doelwaarde, CIE76-afstand, gebruiksvensters en eventuele noodzakelijke beoordeling boven ΔE 10. De drie schaduwniveaus gebruiken dezelfde tint en tellen mee, net als de scrim, het achtergronddoek en de vaste waarden.

De vaste ondergrens is 20 kleuren in Licht, 27 in Donker en 25 in Hoog contrast. Het doorgerekende voorstel komt inclusief die ondergrens op **44, 51 en 47 kleuren**, met **104 unieke kleuren over de drie thema’s**. Het bevat 6.080 toewijzingen. Als alle bestaande groene en warme waarden bovenop het voorstel worden behouden, stijgen de aantallen naar 97, 105 en 100, met 156 unieke waarden. De CSS-kandidaten staan bij de auditbestanden voor beoordeling.

De app leverde 18 voor- en nabeeldenparen op van elk 1.424 × 921 pixels. Negen paren tonen de gewijzigde vlakken in Bladstijl, Pagina-indeling en Afmetingen. Negen tonen de groene akkoordkoppen in de uitleg, de halskeuze en de bestandsnaam in de uitvoergeschiedenis. Elk paar markeert de gemeten elementen en vermeldt de oorspronkelijke kleur, de voorgestelde kleur en het aantal gewijzigde pixels. Op de vast lichte kaarten gebruikt het voorstel donkere koptekst in alle thema’s. De 12 gemeten koppen halen minimaal 13,52 : 1. Voor de overige groene regels is in de rondgang geen zichtbaar effect bevestigd.

[Kleurenblad](kleurenblad/Kleurenblad.html) · [Rekencontrole](kleurenblad/datacontrole.json)

## C · Opmaak per bestand en vaste venstermaat

Alle 38 stijlbestanden zijn beoordeeld. De 28 aangepaste bestanden bevatten samen 1.985 gewijzigde declaraties. De aanvullende omzetting gebruikt vier afrondingen, zeven basistekstmaten en vijf schermdrempels. De vijf drempels zijn vier breedtes (560, 760, 970 en 1100 px) en één hoogte (740 px). De ruwe aantallen verschillende CSS-waarden daalden voor lettergroottes van 60 naar 26, voor hoeken van 29 naar 13 en voor mediavragen van 34 naar 13. Het register vermeldt per bestand de berekeningen, de 22 behouden declaraties voor het muziekblad en de mediafuncties voor afdruk en toegankelijkheid.

De titel **Schrijven** staat weer naast het pictogram. De gemeten afstand ging van 180,25 naar 8 px. Alle 33 opmaakparen zijn 1.424 × 921 pixels, bij dezelfde inhoud, thema’s en toestanden. Het register van de meting identificeert de oude en nieuwe opmaakreferentie per beeld.

[Opmaak per stijlbestand](maatvoering-per-bestand.json) · [Vensters voor en na](voor-na-opmaak.html) · [Vaste venstermaat en paneelmetingen](windows/d31-layout/d31-opmaak.json)

## D · Iconen en de Bes-trompet

De naam en SHA-256 van het meegeleverde pictogrambestand staan samen met de naam en SHA-256 van het werkelijk gebundelde JavaScript in het iconenbewijs. De test vergelijkt ook de getekende paden van het plectrum in het Windows-venster met set 3.1. De 21 schermfactoren zijn uit het meegeleverde bestand gelezen.

`persisted.trumpet` bevat concerttoonsoorten uit de afzonderlijke testpartij. Maat 1 en 5 zijn na herspelling opgeslagen als A♭ en B♭. De geschreven notatie van de Bes-trompet ligt een hele toon hoger en gebruikt daar B♭ en C. De gitaar en de andere partij houden onafhankelijke toonsoortgebeurtenissen. De luisterbare MIDI-tonen en de transpositie blijven dezelfde.

[Set 3.1 in de portable](iconen-3.1.json) · [Genrewissel met toelichting per maat](windows/genre/d30-genrewissels.json)

## D32 · Gebruikscorrecties

- **Grepen.** De keuze in Grepen voorstellen opent het volgende akkoord en geeft de eerste greep focus. Het laatste akkoord blijft open. De handmatige sprong en Ongedaan maken volgen de positie van het gedane werk. De afzonderlijke akkoordtypen in Meer gereedschap blijven een klankproef voor één inzet.
- **Akkoordwisselingen.** De gedeelde instelling staat standaard aan bij afwezige keuze. Akkoorden en Bladstijl gebruiken elkaar direct. Een expliciete keuze voor Uit blijft in het project bewaard. De PDF-proef telt één of twee C7-symbolen en verifieert het betreffende greepdiagram. Een nieuwe regel of pagina telt alleen als wisseling wanneer het akkoord zelf verandert, zoals eerder gevraagd.
- **Bladstijl en akkoordnotatie.** Het venster gebruikt bestaande contrastrollen. De laagste gemeten verhouding van de onderzochte titels, labels, opties en uitleg is in alle drie thema’s 5,90 : 1.
- **Meer gereedschap in Akkoorden.** De opmaak reserveert de volle rij voor een opdrachtlabel en laat lange tekst omslaan. Bij 280, 320 en 360 px en op 100%, 125% en 150% waren er geen overlappende of buitenlopende tekstvakken en geen horizontale schuifbalk.

[Grepen en PDF-instelling](windows/d32-chords/audit-d32-chords.json) · [Contrast en paneelbreedtes](windows/d31-layout/d31-opmaak.json)

## Verificatie en grenzen

De Windows-proeven gebruiken testprojecten en tijdelijke profielen. Het manifest bindt elf uitgifteroutes aan één portable en één SHA-256. De codecontrole omvat 1.010 tests. De repertoireproef omvat 15 gevallen en de genrewisselproef 16. De muzikale PDF-proef toont 24 maten op twee A4’s, inclusief de laatste maat en TAB.

De CSS-dekking beschrijft de doorlopen toestanden. Zeldzame bronfouten, alle mogelijke muisposities, fysieke schermen met andere DPI en elk mogelijk muziekproject vallen buiten de rondgang. De zoekproef gebruikt een vaste lokale testcatalogus. Het kleurenblad simuleert toewijzingen in een meetvenster. Een livegebruikstest met de eigenaar van deze nieuwe build blijft beschikbaar.

[Versie en Windows-manifest](windows/step0-portable-manifest.json) · [Codetests](codecontrole.log) · [PDF eerste en laatste maat](windows/harmony/pdf-eerste-laatste.json)
