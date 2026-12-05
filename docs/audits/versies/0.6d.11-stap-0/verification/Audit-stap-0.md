# Guitarist Companion 0.6d.11-stap-0 · controle D29

Deze controleversie bundelt stap 0 uit de aanvulling op Opdracht 14. De maatvoering, koppen en keuzevormen van Opdracht 14 volgen na deze stap.

## Akkoordfunctie en notatie

In Rock met A♯ groot toont het akkoordenschema **A♯ · I/T, F · V/D, Gm · vi/T, D♯ · IV/S en C7 · II7/S**. Het schema en de suggesties bepalen de trap vanuit klinkende toonklassen. De codeproef vergelijkt de zeven diatonische akkoorden plus V7 en II7 voor alle twaalf grondtonen en zes genres.

Bij A♯, D♯ en G♯ groot zet Rock het voorteken bij de noot. De proef controleert onder meer twee opeenvolgende A♯’s, B♯ en F met dubbelkruis. De korte toelichting staat op het blad en in Theorie. De invoer blijft in ASCII. Schermlabels gebruiken ♯ en ♭ volgens het genre. De naam **Trompet in Bes** blijft behouden. Ctrl+K en zoeken herkennen beide schrijfwijzen.

- [Ongewijzigde 0.6d.10-weergave in de referentierenderer](voor-0.6d.10/akkoordfuncties/rock-akkoorden.png) en [nagemeten functies in 0.6d.11-stap-0](windows/harmony/rock-akkoorden.png).
- [Blad met kruisen per noot](windows/harmony/rock-A-blad.png), [toelichting bij F met dubbelkruis](windows/harmony/rock-A-theorie.png) en [PDF-proef](windows/harmony/rock-A-sharp.pdf).
- [Blad na modulatie naar G groot in maat 5](windows/tonality/modulatie-maat-5-blad.png), [Theorie](windows/tonality/modulatie-maat-5-theorie.png) en [akkoordenschema met toonsoortchip](windows/tonality/modulatie-maat-5-akkoorden.png). Bij de geselecteerde maat staat G groot. Bladkop en chip tonen de openingstoonsoort A♯ groot.

De harmonische tekstvergelijking uit de eerste proef is aangevuld met een afzonderlijke controle van de voortekens. [Cadensvergelijking](d29-theorietekst-diff.md) · [Controle van de typografie](d29-voortekens-vergelijking.json).

## PDF-paginering

De PDF-proef bracht een afdrukfout uit 0.6d.10 aan het licht. De export mat de systemen vóór het blad aan het document was gekoppeld. Het exportvenster berekent de pagina-indeling nu op een tijdelijk blad buiten beeld. De proefpartij bevat 24 maten op twee A4’s. De eerste en laatste TAB zijn zichtbaar boven de paginavoet.

- [Afsnijding in 0.6d.10](voor-0.6d.10/portable/pdf-afsnijding.png), [PDF-pagina 1](windows/harmony/afdruk-pagina-1.png) en [PDF-pagina 2](windows/harmony/afdruk-pagina-2.png).
- [Meting in de geëxporteerde PDF](windows/harmony/pdf-eerste-laatste.json) controleert de positie van maat 1 met fret 3 en maat 24 met fret 14.

## Thema, iconen en toetsenbord

- [Themaproef](windows/style/d29-themas.json) meet de tekst en actieve rand van de partijchips in Licht, Donker en Hoog contrast. De acht vensters per donker thema bevatten geen zuiver witte vlakken groter dan 24 × 24 CSS-pixels. Het laagste chiptekstcontrast was 9,10 : 1 en dat van de actieve rand 4,45 : 1. De uitsluitingen in het meetbestand zijn muziekpapier en miniaturen van muziekpapier. [Nulmeting van de partijchips](voor-0.6d.10/themas/d29-themas.json).
- [Iconencontrole](voor-0.6d.10/iconen/iconen-screen-fit.json) legt de 21 schermfactoren en 56 reguliere inpasfactoren in de iconenset vast. Alle 2.274 vergeleken app-SVG’s bleven bytegelijk. De 54 SVG-vergelijkingen met de aangeleverde pictogrammen wijken alleen af bij de goedgekeurde plectrums en de Blues-halo uit CSS. [Tekstdiff](voor-0.6d.10/iconen/negen-genre-iconen.diff).
- [Toetsenbordproef](windows/chord-flow/opdracht-9-akkoordworkflow.json) controleert dat Tab de huidige stap bereikt en Enter die stil laat staan. Nog onbereikbare stappen hebben een uitleg gekoppeld aan hun toegankelijke beschrijving. [Schermbeeld](windows/chord-flow/stap-0-4-huidige-stap-met-toetsenbord.png).
- [Gereedschapsregister](windows/tools/d29-gereedschappen.json) koppelt alle 38 acties aan de plek waar ze zichtbaar zijn. Voor K102, K103, K291, K540, K085 en K608 is het pictogram ook afzonderlijk gecontroleerd.
- [Ctrl+wiel](windows/wheel/opdracht-11-desktop.json) controleert zoomen bij de aanwijzer als regressieproef.

## Kleurenblad voor Opdracht 14

Het [interactieve kleurenblad](Kleurenblad.html) groepeert 238 oorspronkelijke waarden op functie en CSS-eigenschap. Het [register](kleurrollen-voorstel.json) herleidt elk voorstel tot de betreffende declaraties en geeft waar nodig de te vergelijken vensters aan. Het [PNG-overzicht](Kleurenblad.png) toont de kleuren, het aantal vindplaatsen en een rol per waarde.

- 112 toepassingen voldoen aan de drempel van ΔE 6 én de overeenkomst in functie en eigenschap volgens de inventaris. Voor 170 toepassingen boven ΔE 6 tot en met 10 staan de benodigde vensters in het register. Die voorstellen vragen nog een voor- en nabeeld per venster.
- Groene koppen en warme aardetinten staan apart ter beoordeling. Het voorstel gebruikt zelfstandige rollen voor de speellijn, amber, navigatie, de oranje afspeelknop, theorie, koppen, waarschuwingen, de gevaartint en gedempte iconen. Het schaduwplan onderscheidt drie niveaus, het achtergronddoek, de scrim en de tint.
- Deze controleversie houdt de RGB-waarden van de kleurrollen gelijk waar alleen de naam wijzigt. De vier vervangen generieke namen brengen het aantal `--palette-<hex>`-definities van 238 naar 234. De contrastcorrecties van de partijchips zijn afzonderlijk gemeten.

## Testversie en bewijs

De [Windows-manifestcontrole](windows/step0-portable-manifest.json) bevat per zichtbare proef de SHA-256 van het uitvoerbare bestand en de versie. De meting vóór en na de proeven is gekoppeld aan [SHA256SUMS.txt](../release/SHA256SUMS.txt). De map `voor-0.6d.10` bevat de aparte nulmeting. De portable-nulmeting en de vergelijking in de renderer zijn daar herkenbaar aan hun eigen rapporten. Alle 1.000 codetests en zes zichtbare Windows-proeven slaagden. De volledige [codecontrole](codecontrole.log) staat naast de Windows-proeven.

