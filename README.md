# Guitarist Companion

Een zelfstandige Windows-app voor gitaar en arrangementen met meerdere instrumentpartijen. Open eigen muziek of zoek een uitgave, bewerk noten en akkoorden, oefen en exporteer bladmuziek. Iedere instrumentpartij heeft eigen muziek, bron en instellingen.

## Gebruiken

Start de portable uit de gewenste map onder `Versies`. De app opent met een leeg bewerkbaar muziekblad. Onder **Stuk** kun je zoeken, een bestand openen of een nieuw blad maken. Boven het blad kies je de partijen. Links kies je een van de vijf werkplekken. De bediening rechts volgt de gekozen werkplek en de selectie op het blad.

- **Schrijven** voegt noten toe en bewerkt toonhoogte, duur, technieken en muziektekens.
- **Akkoorden** toont het schema, harmonische functies, speelbare grepen en voorstellen voor het volgende akkoord.
- **Oefenen** regelt tempo, de oefenlus, de tempotrap en de mixer.
- **Bronnen** toont het ingesloten origineel naast de herkende partij. Tijdens je controle kun je maten beluisteren en afvinken.
- **Uitvoer** toont de pagina’s en regelt opmaak, afdrukformaat en export.

Met **Ctrl+K** zoek je in alle opdrachten en voer je de gekozen opdracht uit. De afspeelbalk blijft in elke werkplek beschikbaar.

Klik in de notenbalk op de gewenste plek en druk **1** om een noot toe te voegen. **↑/↓** verplaatsen een noot één diatonische stap; **Delete** of **0** verwijderen deze. Klik in TAB op een snaar en toets de fret in; snel achtereen **1**, **2** geeft fret 12. **0** is daar een open snaar en **Delete** verwijdert. **Ctrl+Z/Ctrl+Y** herstellen bewerkingen. Een instappositie is ook met Tab bereikbaar.

Op een leeg blad kun je via **Noten invoeren op leeg blad** meerdere maten in één keer uitschrijven. Gebruik één regel per maat, bijvoorbeeld `1 | 0:C4/1 1:E4/0.5 | 0:C | sectionName=Intro`. De vier kolommen geven maatnummer, noten, akkoordnamen en maattekens. Inzet en duur zijn in kwarttellen vanaf 0. De partituur verschijnt eerst als voorbeeld. **Toepassen** schrijft de partij in één bewerking. Bij een handgeschreven Bes- of Es-partij stel je de geschreven notatie in. Op het blad en in MusicXML staan de geschreven noten. Oefenen en MIDI gebruiken de klinkende tonen.

Partijen boven het blad wisselen tussen onafhankelijke muziekbladen. Voeg instrumenten, een tweede gitaar, slagwerk of een PDF/partij toe. Een werkmap bewaart alle partijen met hun eigen bronbestanden en voorkeuren. **Deze partij bewaren** schrijft een zelfstandig `.guitarist`-bestand. PDF, MusicXML en MIDI bevatten de actieve partij. G-, F-, alt-, tenor- en slagwerksleutel worden ondersteund. Een MusicXML-partij kan meerdere balken met een eigen sleutel en sleutelwisselingen hebben, bijvoorbeeld een piano met G boven en F onder. Voor onbekende slagwerkstemmen kies je expliciet een MIDI-klank.

Selecteer maten en open onder **Akkoorden** de passage-editor. Bewerk de akkoordkaarten of vergelijk voorstellen voor stemvoering, substituties, dominanten, gemeenschappelijke tonen, pedaaltonen, walkdowns en ritme. Pas het voorstel toe om de geselecteerde maten te wijzigen. Met **Maat oefenen** kies je een fragment, tempo en aantal herhalingen. Een vastgezette oefenlus blijft los van latere bewerkselecties.

Geldige instellingen en inhoudswijzigingen worden op Tab of Enter verwerkt. Ongedaan maken en opnieuw uitvoeren tonen welke bewerking ze herstellen. Lokale greepkeuzes volgen expliciet de algemene voorkeur tot je ze wijzigt; een lokale omkering verandert de greepfamilie niet. Een aanklikbare gitaarhals en greepdiagrammen tonen de werkelijk gespeelde snaren, posities en vingerzetting. Walkdowns vergelijk je naast je huidige partij en pas je alleen na bewuste keuze toe. Een tempolijn toont bronwisselingen en eigen oefentempi. De microfoon gaat uitsluitend na een bewuste keuze aan. Eerder geopende of bewaarde projecten staan bij recente projecten; verwijderen uit die lijst verwijdert het bestand niet.

Gebruik **Uitvoer** voor PDF, MusicXML, MIDI of WAV en **Stuk** om een bewerkbaar `.guitarist`-project te bewaren. De WAV neemt de huidige mix op in de werkelijke speelduur. Geslaagde exports blijven bereikbaar met **Open bestand** en **Toon map**. Oudere projecten blijven leesbaar. Onvoltooide invoer blijft tijdens het werken als concept bewaard. Projectexport bevat de laatst geldige muziek.

Toonhoogten zijn intern klinkende tonen. Oorspronkelijke MusicXML-transpositiegegevens blijven bewaard. Eigen Bes- en Es-partijen met één vaste G-sleutel behouden hun geschreven notatie als je hun MusicXML weer inleest. Voor andere bronbestanden die de app in klinkende tonen weergeeft, staat **Concertnotatie · klinkende tonen** op het blad.

- Internet Archive zoekt in openbare catalogusgegevens, ook op artiest. Het is geen volledige index van moderne gitaarpartijen. Externe zoekacties naar Songsterr en IMSLP openen de website; ze laden niet automatisch een partij. Een specifieke uitvoering hangt af van de beschikbare brongegevens en wordt zonder bewijs niet als bevestigd getoond. Een alternatieve uitgave vraagt instemming nadat de gevraagde bron niet gevonden is. Lokale bestanden zijn ook bruikbaar zonder internet.
- Guitar Pro, MusicXML/MXL, MIDI, ChordPro en teksttablatuur hebben een eigen importroute. De portable gebruikt Audiveris voor gedrukte noten uit PDF, PNG, JPG en TIFF. Bij PDF zie je eerst het echte document voordat je pagina's kiest. Tijdens herkenning staan de actuele fase, herkennerstatus en verstreken tijd centraal; annuleren blijft bereikbaar. Bij een aantoonbare fout in de herkenner wordt maximaal één keer alleen de betreffende pagina via de meegeleverde Poppler-renderer opnieuw aangeboden. De oorspronkelijke PDF blijft behouden; er worden geen muziekpagina's stilzwijgend overgeslagen. Herkenning is een concept dat je naast de originele scan kunt toetsen; onzekere of ontbrekende maten blijven zichtbaar gemarkeerd en worden niet met verzonnen noten gevuld.
- Open een lokale MP3, WAV, FLAC, M4A, AAC, OGG of Opus van maximaal twintig minuten voor een bewerkbare audiotranscriptie. Kies **Rockband** voor drum-, bas- en overige instrumentlagen en optionele herkenning van maatsoortwisselingen. Kies **Orkest** om de gecombineerde herkenning te toetsen aan links en rechts in de stereo-opname. Kies **Vioolsolo zonder begeleiding** om rubato te volgen en het begin van de eerste volle maat te schatten. Vul de maatsoort in en geef bij een onduidelijke puls het kwartnoottempo en het tijdstip van het eerste maatbegin mee. De partijen zijn concepten die je kunt corrigeren en exporteren. Je kunt de herkenning annuleren.
- Een opgeslagen audioproject bewaart de ruwe inzetten en eindtijden in bronseconden, naast de geschreven noten. De lokale herkenner gebruikt één Dettato-sessie voor de opname en de extra analyselagen. Bij voldoende terugkerende accenten onderscheidt de rockherkenning 6/8 met twee groepen van drie achtsten van 3/4 met drie groepen van twee.
- Tablatuur met onbekend ritme kan met een metronoom of ingevoerd ritme worden geoefend. Meeluisteren vraagt microfoontoegang en werkt lokaal. In het project worden oefenresultaten bewaard. Bij ruis of hoorbare begeleiding kan de beoordeling onzeker blijven.
- In de mixer kies je bij **Klank** achtereenvolgens een categorie, instrument en opname. De drie lijsten blijven zichtbaar en filteren op je keuze. Pictogrammen tonen waar mogelijk de instrumentbouw en speelwijze. De klankbanken werken offline en worden geladen voor de partijen die ze nodig hebben. General MIDI-programmanummers blijven beschikbaar voor uitwisseling. De opnamekeuze wordt opgeslagen in het project. Onder **Speelwijze en opname** staan de klankbron en het klinkende opnamebereik.
- Klankeffecten uit Arrangement spelen mee in **Oefenen**. De afspeellaag voert toonbuigingen met terugkeer, vibrato, dynamiek, demping, versieringen, tremolo en gespreide akkoorden uit op de muziekklok. **Laat uitklinken** verlengt de speelduur op een toegewezen snaar, tot een volgende aanslag of begrenzing van de passage. Technieken gebruiken waar mogelijk een passende opname. Flageoletten, feedback en plectrumschraap gebruiken een klankbenadering.
- De instrumentcatalogus beschrijft het speelbereik, de klankvorming en de bron per bank. [Instrumentenbibliotheek](docs/instrumentenbibliotheek.md)
- De gecontroleerde A4-projecten behouden de bronbalkjes van achtsten/zestienden, frasering en letterlijke eindebeugellabels. Dans les rues d’Antibes heeft een vastgelegde route met 159 maatbezoeken en 636 tellen voor oefenen en MIDI. Waar de bron een aantal live rondes of tempo openlaat, is de gekozen oefeninstelling expliciet vermeld.

## Gecontroleerde PDF-uitgaven

De actuele releaseproeven staan in de [audit van 0.5.21](docs/audit-0.5.21.md). Die beschrijft de live zoekroute, de piano-import met twee balken, de Windows-bediening, de snelheidsmetingen en open praktijktests.

De originele A4-uitgave `Big butter and egg man C.pdf` wordt bij opnieuw importeren op inhoud herkend en aangevuld met de aan die bron gecontroleerde muziek: 36 maten, 133 geschreven noten, 28 akkoordwisselingen, de triool in maat 29, `To Coda` rechts boven maat 28, het codateken bij maat 33 en de slotstreep bij maat 36. Volgens de bevestigde aanwijzing van de gebruiker opent maat 1 de herhaling en sluit maat 32 deze. De gecontroleerde herkenning geldt voor de oorspronkelijke SHA-256 `4660d2d8ef81871edf4e37c25cc84777cac7ad790a3e6433ca6c09e10b41e089` en de gecontroleerde A4-herverpakking met SHA-256 `61766c909d5e850faa05ce58bb3d715ba1bed9195754eee88349709401292ed2`. De nieuwe Baby Brown C-kopie is op dezelfde manier gecontroleerd. De herkenning selecteert de transcriptie op de SHA-256 van het bestand. De werkelijk geopende PDF blijft de ingesloten bron.

De bron vermeldt geen tempo: 90 BPM is een oefeninstelling. De bevestigde route speelt maten 1–32, herhaalt 1–28 en gaat na maat 28 naar de coda in maten 33–36. De herhaling en codatekens blijven behouden bij opslaan, heropenen en PDF-/MusicXML-export. Ze zijn ook afzonderlijk in de maatmarkeringen te bewerken. De normale maatgrenzen worden met één enkele streep getekend; expliciete dubbele strepen, herhalingen en slotstrepen behouden hun eigen notatie.

Versie 0.2.2 vangt uitsluitend EPIPE-fouten van afgesloten stdout/stderr op voordat de bibliotheken worden geladen. De regressieproef sluit de logverbinding midden in echte Node- en Electron-schrijfopdrachten; daarna worden een vervolghandeling en een echt venster met werkende knop gecontroleerd. Andere fouten behouden hun normale afhandeling.

## Bouwen

Gebruik een gratis opensource-editor zoals VSCodium en Node.js 22.18 of hoger. De app gebruikt JavaScript en TypeScript op Electron en Vite. De actuele architectuur en controlecommando’s staan in [AGENTS.md](AGENTS.md). De muzieklogica, Windows-schil, interface en tests zijn voor dit project geschreven. Het oude Partituur Studio-project dient als functieoverzicht. De bibliotheken en de herkenningsbundel zijn onafhankelijk uit hun officiële distributie opgehaald.

```powershell
npm ci --no-audit --no-fund
node node_modules/electron/install.js
pwsh -NoProfile -File scripts/prepare-omr.ps1
python scripts/prepare-poppler.py
npm test
npm run build
npm run test:desktop
npm run portable
```

`npm run portable` schrijft de Windows x64-executable en de SHA-256 naar `release/`. Het bouwscript gebruikt de vergrendelde npm-versies. De Audiveris-voorbereiding verifieert het Windows-pakket en het Engelse OCR-model. De eerste bouw downloadt bouwonderdelen. De uitvoer bevat de lokale herkenningsengine en heeft daarvoor geen installatie of internet nodig. [Audiveris-bron](https://github.com/Audiveris/audiveris/tree/5.11.0) · [Licentie van het OCR-model](https://github.com/tesseract-ocr/tessdata/tree/4.1.0)

De desktopproef voert acties in een geïsoleerd profiel uit. Ze gebruikt vaste bronantwoorden, een virtueel audio-invoerapparaat en echte bestandsuitvoer. Voor een aanvullende herkenningsproef geef je `--smoke-scan=D:\pad\partituur.pdf` mee. Met `--smoke-out=D:\pad\nieuwe-testmap` schrijf je het rapport en testbestanden in een eigen lege map. Dezelfde opties zijn beschikbaar op de portable met `--self-test`.

Voor `prepare-poppler.py` is bij het bouwen Python 3.14 of hoger nodig. Het script downloadt uitsluitend exact vastgelegde pakketten en controleert de pakket-, DLL- en licentiehashes tegen `scripts/poppler-runtime-lock.json`. De portable bevat Poppler 26.11.0 en alle benodigde onderdelen; de gebruiker hoeft Python of Poppler niet te installeren. De bouw weigert een onvolledige, gewijzigde of niet van licenties voorziene bundel.

De [auditrapporten en meetbestanden](docs/audits/README.md) staan bij de broncode.

## Verificatie van 0.1.0

- Alle 38 automatische tests slaagden. Ze controleren onder meer bronkeuze, Guitar Pro-import, herhalingen, tempowisselingen, greepkeuze en het teruglezen van geëxporteerde bestanden. [Testlog](test-results/unit-final.txt)
- De definitieve portable doorliep negen scenario’s met 46 muisklikken. Een tweede gelijktijdige start gebruikte een aparte uitpakmap en doorliep acht scenario’s. De zoekroute gebruikte vaste catalogusantwoorden. Een aparte live proef vond drie uitgaven van *Greensleeves*. [Hoofdtest](test-results/release-verified/report.json) · [Parallelle test](test-results/release-parallel/report.json)
- De hoofdtest herkende lokaal de eerste pagina van een publieke Audiveris-proefscan en maakte een gitaar-PDF van de gekozen stempartij. Alle zes pagina’s uit de gegenereerde staande, liggende en herkende PDF’s zijn gerenderd en visueel gecontroleerd. [Voorbeeld-PDF](test-results/release-verified/Eerste-omloop.pdf) · [Herkenningsconcept](test-results/release-verified/herkende-gitaarpartij.pdf)

De meeluisterproef gebruikte een virtueel invoerapparaat en nagemaakte gitaaraanslagen. Een gebruikerstest met een fysieke gitaar en met gitaristen uit verschillende taalgroepen is nog niet uitgevoerd. De Windows-executable is niet digitaal ondertekend.
