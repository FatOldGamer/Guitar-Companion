# Guitarist Companion 0.6d.27 — audioproeven

Met **Bestand openen** kun je een lokale opname tot twintig minuten openen. Kies Rockband, Orkest of Vioolsolo zonder begeleiding. Alle herkende partijen blijven bewerkbaar en hebben elk een eigen PDF- en MIDI-export. Je kunt herkenning annuleren terwijl de oorspronkelijke opname en het geopende project behouden blijven.

## Metingen van de portable

De drie gecontroleerde muziekproeven gebruiken eigen stereo- of mono-opnamen met bekende instrumentpartijen. Een herkende inzet telt als overeenkomst bij dezelfde toonhoogte en hoogstens 80 ms verschil. Voor drumtype wordt het General MIDI-slagwerknummer vergeleken. Maatbeginnen zijn gemeten in het opgeslagen project met de bijbehorende tempokaart.

| Proef | Resultaat | Grenzen |
| --- | --- | --- |
| Rockband | Gitaar 138 van 160, bas 65 van 67 en drums 85 van 165 met juist drumtype en juiste inzet. Alle twaalf volle maatbeginnen kloppen binnen 11 ms. De app vond 152 BPM en 7/8 → 4/4 → 7/8. | Exacte gitaarklank en veel afzonderlijke drumtypes blijven onzeker. De lage D van dit fragment vraagt Drop D. De standaardstemming toont daar `?` in TAB en bewaart de toonhoogte op de notenbalk. |
| Orkest | Viool, cello en klarinet werden als aparte partijen herkend. Beide stereoweergaven bevestigden 151 inzetten. 157 van 194 toonhoogtes en inzetten kwamen overeen, waarvan 98 ook bij het exacte instrument hoorden. | Hoorn, fluit en gestemde pauken werden gemist of verkeerd toegewezen. Er verscheen een drumlijn en de stereocontrole voegde geen nieuwe noten toe. Het terugvaltempo van 120 BPM verschilde van 102 BPM in de referentie. Eén van elf volle maatbeginnen lag binnen 80 ms. |
| Soloviool met rubato | Alle 44 noten binnen 80 ms. De eerste volle maat lag 15 ms na de referentie en de tien maatbeginnen weken gemiddeld 14 ms af. De app vond de opmaat en maakte elf tempomarkeringen. | De maatsoort 3/4 was opgegeven. Bij de proef met een handmatig ingevuld maatbegin week de eerste volle maat minder dan 1 ms af. |
| Bach, echte vioolopname | In de automatische export kwamen alle 55 toonhoogtes in volgorde overeen met de onafhankelijke partituur. Met 42 BPM en het maatbegin op 0,9922 s werd de zestiende opmaat gevonden. | Automatisch werd een snellere onderverdeling als tel gekozen en bleef het maatbegin open. Met de handmatige hints vielen de volgende maatbeginnen nog circa 0,33–0,34 s te vroeg. Bij het kwantiseren kwamen sommige snelle noten op dezelfde tel terecht. |

De Bach-proef gebruikt de eerste twintig seconden van *Allemanda* uit BWV 1004. De opname is beschikbaar onder CC0. De partituurvergelijking gebruikt de afzonderlijke editie van Hajo Dezelski. [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Bach_Partita_2_-_Allemanda_-_18-04-2013.ogg) · [Mutopia](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1423)

## Verificatie

- 1.119 codetests zijn geslaagd, inclusief de repertoireproeven voor *Dans les rues d’Antibes* en *Did you mean it*. TypeScript, lint, importcontrole en opmaakcontrole zijn geslaagd. Zie `codecontrole.log`.
- Zeven zichtbare Windows-proeven liepen van het openen van de opname via bewerken en ongedaan maken naar opslaan, heropenen en afzonderlijke PDF- en MIDI-export. De MP3-proef controleerde ook annuleren tijdens de lokale herkenning. Dezelfde portable heeft daarna de twee Bach-proeven gedraaid.
- De eerste Windows-proeven brachten terugval door ontbrekende rockbestanden en een te hoge stereodrempel aan het licht. De eindproef controleert welke herkenningsfasen werkelijk draaien en welke partijen daadwerkelijk opgeslagen zijn. Het buildscript verifieert de 544 bestanden van de rockmodule ook na het verpakken.
- De limiet van twintig minuten is in de voorbereiding en de rockmodule getest. De vergelijkingen van herkenning en ritme gebruiken korte fragmenten.
- Het testbestand en de uitgeleverde portable hebben SHA-256 `853338ebda4d5217f04fcab65593a8ab80488bb5157e672980bc14517f1b18f5`. De lokale broncommit is `27285c2`.

## Opgegeven repertoire

De vijf YouTube-links zijn vastgelegd als referenties voor vervolgproeven. Deze bouw gebruikt de lokaal meegeleverde vooraf getrainde modellen. Er is geen modeltraining of kwaliteitsmeting op de vijf YouTube-uitvoeringen gedaan. [TOOL, Invincible](https://www.youtube.com/watch?v=hxsld16TjSU) · [Hendrix, All Along the Watchtower](https://www.youtube.com/watch?v=TLV4_xaYynY) · [Beethoven 9 onder Muti](https://www.youtube.com/watch?v=rOjHhS5MtvA) · [Bach door Hilary Hahn](https://www.youtube.com/watch?v=iEBX_ouEw1I) · [Paganini, Caprice 24](https://www.youtube.com/watch?v=PZ307sM0t-0)
