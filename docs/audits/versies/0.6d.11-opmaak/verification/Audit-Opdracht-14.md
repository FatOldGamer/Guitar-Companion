# Guitarist Companion 0.6d.11-opmaak

Deze controleversie verwerkt A1 tot en met A4 uit de tweede aanvulling op Opdracht 14 en de vrijgegeven opmaakdelen. Het kleurvoorstel staat als zelfstandig beoordelingsblad bij de oplevering. De app gebruikt het bestaande palet. 

## A1 · Genrewissel

De genrewissel herspelt de openingstoonsoort, modulaties en akkoordnamen als het nieuwe genre de bestaande toonsoort niet in zijn keuzelijst heeft. De bewerking behoudt de klinkende toonhoogtes, posities, akkoordkwaliteit en slashbas. Het project ondersteunt ongedaan maken en opnieuw uitvoeren als één bewerking.

De Windows-proef probeert Rock A♯, D♯ en G♯ groot in Standaard, Akoestisch, Klassiek, Blues en Jazz. Ze controleert daarnaast B♭ groot van Standaard naar Rock. De eerdere melding over functielabels na modulatie is ingetrokken nadat de maatgebonden toonsoorten live waren gecontroleerd.

[Reproductie in 0.6d.11-stap-0](voor-stap-0/genre/A-naar-standaard.png) · [A♯ naar B♭ in de nieuwe build](windows/genre/A-naar-standaard.png) · [16 genrewissels](windows/genre/d30-genrewissels.json)

## A2 · Schermfactoren

Het losse bestand bevat precies 21 regels. Per regel staan genre, pictogramnaam en factor in `small`. De broncontrole vergelijkt de waarden met `src/icons-data.json` in de aangewezen versies.

[Schermfactoren](iconen-screen-fit.json) · [Broncontrole](iconen-screen-fit-controle.json)

## A3 · 63 naar 64 schaduwwaarden

Vier geschreven waarden maakten plaats voor rolverwijzingen. Het nieuwe inzetlijntje van 2 px onder de actieve partijchip telt mee als `box-shadow` en verklaart de ene extra declaratie. [Hertelling](A3-schaduwtelling.md)

## A4 · Windows en PDF

De 15 repertoireproeven met Big Butter and Egg Man, de Amazing Grace-scan, vier mixerpartijen en PDF- en WAV-uitvoer draaien in één van de negen zichtbare routes. De overige routes controleren onder meer genrewissel, thema’s, toetsenbord, Ctrl+wiel en het bouwstenenvenster. De manifestcontrole legt per route de SHA-256 vast. De aparte Rock-PDF-proef verifieert de inhoud van de eerste en laatste maat met TAB op de twee A4’s.

[Windows-manifest](windows/step0-portable-manifest.json) · [15 repertoireproeven](windows/repertoire/audit-d8.json) · [Eerste en laatste maat in PDF](windows/harmony/pdf-eerste-laatste.json) · [Codetests](codecontrole.log)

## Maatvoering, koppen en keuzevormen

De opmaak gebruikt zes afstandsmaten, vier hoekradii, zeven lettergroottes en vaste lagen. De migratie van de actieve werkplekken en dialogen omvat 520 CSS-declaraties. Negen declaraties bevatten een maatstap groter dan 2 px. De meting vermeldt de declaratie en de oude en nieuwe waarde. Afdrukmaten, noten- en grepenweergave en kleine uitlijncorrecties hebben eigen maten. Enkele maatdeclaraties zoals de ongebruikte `.progression-note-value` verschijnen niet in het draaiende venster. De bestaande schaduwkleuren zijn onderdeel van de kleurvoorstelling. Over de volledige bron telt de meting 29 geschreven radiuswaarden en 60 lettergrootte-expressies. Daarin tellen tokenverwijzingen en schaalberekeningen afzonderlijk mee. De 64 schaduwexpressies en 34 mediaqueryvarianten komen ook uit oudere werkbladen, afdrukweergave en specifieke vensters. De volledige bron blijft op 296 kleurwaarden en drie `!important`-regels.

Paneelkoppen gebruiken gewone hoofdletters. Dialoogkoppen tonen Sluiten. Escape sluit het venster. Een geselecteerde keuze is ook aan het vinkje te herkennen. De selectie houdt de bestaande kleur van de bediening. Notatiesymbolen, afdrukstijlen en systeemeigen vensters behouden hun eigen bediening en schaal. De bouwstenenproef gebruikt de gedeelde stijlbladen en doorloopt 18 thema- en genrecombinaties, keuze, annuleren en sluiten.

[Maatmeting](maatvoering-meting.json) · [Vensters voor en na](voor-na-opmaak.html) · [Bouwstenenproef](windows/bouwstenen/opdracht-14-bouwstenen.json)

## Kleurenblad B1–B7

Het vernieuwde blad vertrekt bij de functie en houdt tekst, rand, vlak, lijn en schaduw apart binnen die functie. Alle 1.545 toepassingen van de 238 oorspronkelijke waarden zijn herleidbaar. Er zijn 176 vlakken aan een laag toegewezen, zeven ontbrekende rollen hebben een voorstel per thema en er zijn aparte waarden voor selectie, accent en focus. De 63 declaraties met selectieblauw zijn in de controlegegevens terug te vinden. Dominant en Afspelen delen hun bestaande oranje. CIE76 (D65, sRGB) vergelijkt waarden bij gelijke dekking.

Per rol en thema staan een nulmeting, een voorstel tot en met ΔE 6 en een prognose tot en met ΔE 10. De prognose bevat alleen voorwaardelijke keuzes. Het besluitblad geeft aan bij welke 1.364 toepassingen per thema beeldbewijs gevraagd is. De unie over de thema’s gaat in de prognose van 296 naar 291. Binnen de geldende afspraken vragen de bestaande vaste en gereserveerde kleuren minstens 75 waarden in Licht, 82 in Donker en 80 in Hoog contrast. De grens van 60 is met die ondergrens onhaalbaar. De zeven extra rollen en hun kleurvarianten maken ook zichtbaar waar de eerstvolgende reductie begrensd is.

De 14 groene en 104 warme toepassingen blijven bij het besluit van de eigenaar staan. De voor- en nabeelden omvatten acht vensters in Licht en Donker. Groene kopregels waren in die toestanden overschreven door de bestaande stijl van de werkplekken. De rand van de laadindicator was buiten beeld en staat in het kleurstaaloverzicht. Het schaduwvoorstel onderscheidt drie niveaus, één achtergronddoek, één scrim en één tint. Het voorstel is opgesteld zonder de productiepaletwaarden te wijzigen.

[Interactief kleurenblad](kleurenblad/Kleurenblad.html) · [PNG](kleurenblad/Kleurenblad.png) · [Datacontrole](kleurenblad/datacontrole.json) · [Vergelijking groen en warm](kleurenblad/B6/B6-kleurvoorstellen.html) · [Paletvoorbeelden](kleurenblad/B6/B6-paletvoorbeelden.png)

De naam van het uitvoerbare bestand is vóór de proeven gelijkgetrokken met de versienaam. Het testmanifest en het releasemanifest zijn daarna op hetzelfde bestand gemaakt. [Bouwlog](bouw-portable.log)
