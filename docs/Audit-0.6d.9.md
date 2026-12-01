# Guitarist Companion 0.6d.9

De zes opdrachten zijn gebouwd op 0.6d.8. Zo blijven de eerdere verbeteringen aan broncontrole D13–D16 beschikbaar. Eerst is de toepassing per inzet hersteld, daarna de navigatie in het greepvenster. Die wijzigingen gebruiken dezelfde bestanden.

| Opdracht | Wijziging en bestanden | Verificatie en commit |
|---|---|---|
| 1 · Iconen | De ZIP levert de 379 tekeningen, aliassen en zes pennen. `ui-icons.mjs`, `ui-icons.css` en de generator delen één JSON-bron. Het projectgenre is een instelling van het hele muziekstuk. | 2.274 SVG’s, 7.284 rasterproeven zonder afsnijding en 24 lijndiktemetingen. De 18 schermafbeeldingen en de interactieve SVG-catalogus staan bij het testbewijs. `9f335a2` |
| 2 · Akkoordkeuze | `progression-workbench.mjs` en `grip-gallery-navigation.mjs` tonen de voortgang, slaan een gekozen greep op en geven de eerste greep van het volgende akkoord focus. | Vijf akkoordnamen, teruggaan, deselecteren, overslaan en een eigen greep getest. Na de laatste keuze krijgt Vergelijken focus. `d327337` |
| 3 · Zoom | `score-zoom.mjs` houdt het punt onder de muis op zijn plaats. De zoom blijft staan bij wisselen van partij. | In een zichtbaar venster verschoof maat 12 maximaal 0,57 px op het blad en 0,50 px in het ensemble. Gewoon scrollen, grenswaarden en regelmodus zijn beproefd. `3e57c0a` |
| 4 · Grepen toepassen | `progression-model.mjs` en `progression-grip-impact.mjs` beslissen per inzet en tonen de aantallen vóór de handeling. Alleen diagrammen laat de noten staan. | De proef gaf vier inzetten nieuwe noten en twee dubbele inzetten alleen een diagram. Eén keer ongedaan maken herstelde de partij. `2ea2d98` |
| 5 · Werkplek Akkoorden | `d5-chord-workspace.mjs` toont één primaire actie, de taakvolgorde, ingeklapt Onderzoek en een blijvende Rustig-voorkeur. | Met een gekozen akkoord daalde het aantal omlijnde secties van 6 naar 0. De nieuwe taakbediening toont in de Windows-proef één tekst- of accentknop. De catalogus bevat 94 opdrachten in 26 groepen. `c21438c` |
| 6 · Sneltoetsen | `keyboard-shortcuts.mjs` voedt de afhandeling, tooltips, toegankelijkheidsinformatie en hulp. Invoervelden houden de bediening. | Alle 61 voorstellen zijn in het register getest. In Windows zijn onder meer 5, R, V, X, Ctrl+K en Ctrl+Enter doorlopen. `36dfdb7` |

De hypotheses over het greepvenster, de oude zoom en de notenvervanging zijn in 0.6d.8 bevestigd. De 93 opdrachten uit de audit waren een catalogusschatting. De nulmeting in de draaiende versie telde 10 knoppen en 4 omlijnde secties zonder akkoord. Na plaatsing van één akkoord waren dat 28 knoppen en 6 secties. De meting van de nieuwe taakbediening telt de werkbalkacties afzonderlijk van akkoordkaarten en grepen.

Voor 21 icoon-pencombinaties was extra inpassing nodig bij de kleinste maten. De ZIP, de tekengegevens en de penrecepten zijn behouden. De afzonderlijke oudere vergelijkpagina ontbrak. De geleverde catalogus biedt vergelijking en SVG-export met de data uit iconenset 3.

Rock toont bemolde toonlabels enharmonisch met kruisen. Waar een toonsoort geen leesbare voortekening met kruisen heeft, staan de tekens bij de noten. Molleacties blijven beschikbaar. De twee molpictogrammen blijven herkenbaar. Verlaagde akkoordgraden worden voluit beschreven. De bronspelling en de klinkende toonhoogtes blijven in het project beschikbaar.

De zes emblemen staan in de projectinstellingen en het greepvenster gebruikt diezelfde keuze. X blijft palm mute en Shift+X blijft dode noot. De tooltip vermeldt de afwijking van Guitar Pro. Een afzonderlijk toetsprofiel, instrumenttekeningen, akkoorddiagrammen en sleutelvoorbeelden vallen buiten deze versie. De lettergrootte is niet op afzonderlijke fysieke beeldschermen beproefd.

Typecontrole, lint, importgrenzen en opmaakcontrole zijn geslaagd. Van de 978 codetests slaagden er 976 in de standaardrun. De twee optionele proeven zijn met de bestaande proefprojecten Antibes en *Did you mean it* alsnog uitgevoerd en geslaagd. De Windows-regressie doorliep vijftien scenario’s, waaronder het venster van 800 × 650, PDF-herkenning, PDF-export en WAV-export.
