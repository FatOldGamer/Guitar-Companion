# Guitarist Companion 0.5.21 — audit

## Muziek, bronnen en export

| Onderdeel | Audit en herstel |
| --- | --- |
| MusicXML met meerdere balken | Een partij kan nu een eigen sleutel per balk opslaan. De invoer bewaart ook sleutelwisselingen binnen een maat. De pianoproef controleert G en F in het echte Windows-blad, een bewerking op de onderste balk, heropenen, MusicXML en PDF. Een afzonderlijke altvioolpartij houdt haar eigen sleutel. |
| Zoeken | De catalogus herkent schrijfwijzen zoals `Rondeau, Michel` en `Michel Rondeau` als dezelfde naam. Een langere titel als *Mumbo Gumbo* geldt niet als de gevraagde titel *Gumbo*. De zoekknoppen voor andere websites nemen titel, artiest, componist en versie mee. |
| Liveproeven | *Andante Patetico e Dolorosa* leverde aparte trombone- en altvioolexports uit de gevonden MusicXML. *Greensleeves* doorliep de originele PDF, herstelpoging en drie exports als herkenningsconcept. *Pneuma* toont de officiële drumbron als fragment van 5:40 tot 7:40. De liveproef controleerde de drie originele PDF-pagina’s. |
| Partij kiezen | Online slagwerkpartijen blijven bruikbaar. Bestandsformaten staan bij de gevonden partijen. Daardoor is een MusicXML-partij te onderscheiden van een versie met dezelfde naam in MIDI. |
| PDF-herkenning | De echte *Greensleeves*-bron bracht een fout in de tempoherkenning van Audiveris aan het licht. De app kan één keer alleen tekortgeschoten pagina’s opnieuw als afbeelding aanbieden. De ongewijzigde PDF blijft de bron. De versie blijft een herkenningsconcept zolang ritme, partijen of bronnoten controle vragen. Importfeedback is bereikbaar in het actieve zoekvenster, naast de route om opnieuw te kijken of een ander bestand te openen. |
| Bestanden en zelfstandige partijen | De werkruimtetest voegt eerst een echte MXL toe met tenorsleutel en daarna de oorspronkelijke *Baby Brown*-PDF. Noten en instellingen van bestaande partijen blijven bij controle gelijk. De herkende *Baby Brown* heeft 81 maten, 348 noten en 110 akkoorden. De tests controleren verder opgeslagen projecten en de inhoud van PDF, MusicXML en MIDI. |

## Bediening en snelheid

- De Arrangement-proef activeert 175 gereedschappen met een passende selectie. De tests vergelijken de opgeslagen of gespeelde uitkomst en controleren ongedaan maken. De Gitaarproef loopt langs 37 handelingen voor akkoorden, grepen, toonmateriaal en vergelijkingen.
- Werkruimtescenario’s dekken Bestand, meerpartijenweergave, Opmaak, Tempo, Beeld en zwevende vensters. Afzonderlijke proeven controleren Kaarten, de oefenbalk, de mixer, export en TAB-selectie. De rapporten onderscheiden geregistreerde actie-ID’s, werkelijk bediende gereedschappen en gecontroleerde uitkomsten.
- De inline akkoordinstellingen passen in een werkvenster van 900 pixels. De knop voor de geselecteerde akkoorden, greepstatus en basvoorkeur blijven leesbaar. De TAB-proeven vonden een focuswissel naar een andere toon na Delete. De herstelproef bevestigt dat de cursor op dezelfde snaar en tel bij de nu lege positie blijft.
- De editor hergebruikt waar mogelijk de VexFlow-weergave van muzieksystemen die bij een nootbewerking gelijk blijven. De volledige lay-out wordt opnieuw bepaald wanneer de gewijzigde muziek daarom vraagt. PDF stelt het blad zelfstandig samen. De geschiedenis kan een ongewijzigde partituur intern delen bij instellingenwijzigingen. Opgeslagen bronnen gaan bij partijkopieën niet meer als onderdeel van de hele werkmap door een extra JSON-schrijf- en leescyclus.
- De snelheidsproef stuurt echte pijltoetsen naar 20, 81 en 200 maten en verifieert de gewijzigde toon. Daarnaast opent de proef werkmappen met 3, 10 en 25 afzonderlijke PDF’s, controleert de bewaarde broninhoud en opent de PDF-voorvertoning. De meetwaarden horen bij het geteste Windows-systeem. De uitkomst is geen norm voor andere computers.

| Maten | Nootbewerking p95 vóór hergebruik | Nootbewerking p95 met hergebruik |
| --- | ---: | ---: |
| 20 | 128 ms | 127 ms |
| 81 | 314 ms | 247 ms |
| 200 | 1.506 ms | 654 ms |

Deze vergelijking gebruikt beide ontwikkelmetingen op dezelfde werkmapproeven. De verpakte herhaling liep tegelijk met andere Windows-proeven. Daarbij bleef het laatste ongewijzigde muzieksysteem behouden bij alle tien gemeten wijzigingen per werkmap. Werkmappen met 3, 10 en 25 PDF’s hadden bij die herhaling een p95 van 261, 347 en 550 ms tot heropenen. [Nulmeting](../.local/companion-0521-perf-before/workspace-performance-report.json) · [Meting met hergebruik](../.local/companion-0521-perf-candidate/workspace-performance-report.json) · [Verpakte meetproef](../verification/companion-0521/snelheid/workspace-performance-report.json)

## Proces en afhankelijkheden

- Een fout door een bezette testmap verscheen als Electron-foutvenster. De geïsoleerde proef stopt nu met een exitcode en een logmelding. Een proef met een vooraf aanwezig bestand bevestigt dat dit bestand byte-identiek blijft.
- De npm-controle van productieafhankelijkheden meldde op het moment van de audit nul bekende kwetsbaarheden. De Windows-schil gebruikt processandbox, contextisolatie, een afgeschermde preload en een begrensde lijst met toegestane openbare bronpaden. De integriteitscontrole van Electron en de SHA-256 van de portable maken controle van de uitgave mogelijk.

## Bewijs van de einduitgave

De complete automatische regressiesuite is geslaagd met **771 tests**, zonder overgeslagen tests. De zelfstandige Windows-executable is uitgevoerd voor de pianoproef en beide echte zoekroutes. De verzegelde app is daarnaast getest op de werkruimte, selectiegedrag, Arrangement, oefenen, de brede bediening en projectbestanden. Enkele proeven dekken specifieke bedieningstoestanden. Zij bewijzen geen uitputtende combinatie van alle mogelijke selectie-, scherm- en broninstellingen.

- [Automatische regressies](../.local/companion-0521-acceptance-unit.log) · [Portable en SHA-256](../release/Guitarist-Companion-0.5.21-Portable/SHA256SUMS.txt)
- [Pianoproef, drie scenario’s](../verification/companion-0521/piano-final-20261129-000929/piano-clefs-report.json) · [PDF uit de portable](../verification/companion-0521/piano-final-20261129-000929/03-piano.pdf)
- [Echte zoekresultaten en twaalf scenario’s](../verification/companion-0521/zoeken-live/source-workspace-report.json) · [Echte PDF-herkenning en herstel](../verification/companion-0521/zoeken-pdf-live/source-workspace-report.json)
- [175 Arrangement-gereedschappen](../verification/companion-0521/arrangement-eind-d37a48f7/arrangement-inline-report.json) · [Brede Windows-bediening](../.local/companion-0521-final-packaged-gui/workspace-040-controls/workspace-040-controls-report.json) · [37 Gitaar-activiteiten](../.local/companion-0521-post-harmony-03/harmony-overhaul-report.json)
- [MXL, PDF, onafhankelijke partijen en export](../verification/companion-0521/werkruimte-eind-ca569287/workspace-040-report.json) · [Acht selectieproeven](../verification/companion-0521/tab-eind-54c1294a/note-delete-report.json) · [Bezette testmap](../.local/companion-0521-collision-result.json)

## Klank en bestanden

- De bibliotheek levert 114 klankbanken. Nieuw zijn de C-trompet op basis van IRCAM TinySOL, de Conn-baritonsaxofoon in Es en de Kala-concertukulele. De volumeaudit mat 12.354 aanslagen. Het merk en model van de door IRCAM opgenomen C-trompet staan niet in de gepubliceerde broninformatie. [Instrumentenbibliotheek](instrumentenbibliotheek.md)
- Het archief bevat de historische snapshots. De eerder verspreide verificatie, voorgangers en beide actieve publicaties staan onder de hoofdmap. De oude ingangen blijven bereikbaar via Windows-mapverwijzingen. Bij de 2.387 publicatiebestanden is de inhoud vóór en na gecontroleerd. De eigen recente *Makin’ Whoopee*-bewerking en de eerdere publicatieversie zijn beide aanwezig. [Centrale locaties](<../Archief/Lees mij.md>)

## Open verificatie

- De microfoonbediening is met gesimuleerde invoer gecontroleerd. De proef met een echte gitaar en microfoon kon deze sessie niet plaatsvinden. Ook is er nog geen taakproef met muzikanten uit meerdere taal- en ervaringsgroepen.
- De opnamebronnen voor de Engelse hoorn, bassaxofoon, sopraanukulele en baritonukulele boden nog geen aantoonbare combinatie van de juiste instrumentvariant en toestemming voor herdistributie als klankbank.
- Exacte online bladmuziek blijft afhangen van de beschikbare bron. Een echte catalogusvondst of een geslaagde PDF-export bevestigt op zichzelf de noten van een onzekere scan niet. De testresultaten noemen de bron en de herkenningsstatus.
- MusicXML bewaart ook stemmen binnen één balk. De bladweergave gebruikt daar nog dezelfde gezamenlijke stokindeling als voorheen. Dat staat los van de nieuwe afzonderlijke G- en F-balken met accolade.
