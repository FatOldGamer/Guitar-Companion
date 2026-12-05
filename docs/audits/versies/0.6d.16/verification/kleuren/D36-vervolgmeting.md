# D36 · vervolgmeting van kleurtoewijzingen

In de bestaande meting waren 785 toewijzingen zichtbaar in een echt venster. Een aanvullende reeks van veertien meetmomenten in Licht, Donker en Hoog contrast leverde **105 extra zichtbare toewijzingen** op. Daarvan waren er 96 afwezig in de vorige reeks en 9 aanwezig op een verborgen element. Het gecombineerde totaal komt daarmee op 890. Voor 2.439 van de oorspronkelijk 2.535 afwezige toewijzingen ontbreekt nog zichtbaar bewijs.

De meetreeks omvat uitvoergeschiedenis na een werkelijke MIDI-export, een ongeldig MusicXML-bestand met behoud van het bestaande stuk, het maatverplaatsingsmenu en ongeldige akkoordinvoer. Alle drie de geëxporteerde bestanden begonnen met de MIDI-header `MThd`. De proef gebruikte tijdelijke projecten, een eigen profiel en hetzelfde Windows-vensterformaat van 1424 × 921 pixels. De meting liep in Electron met de ongewijzigde `app.asar` van 0.6d.15. De bijbehorende portable en het gepubliceerde bestand hadden dezelfde SHA-256. De meetreeks registreert zichtbare toepassingen van selectors. De daadwerkelijke kleur stemde voor 70 van de 105 toewijzingen overeen met de geregistreerde doelkleur in minimaal één meetmoment.

## Leesbaarheid van de akkoordkaarten

Een zichtbaar probleem kwam aan het licht in Donker en Hoog contrast. De werkbalk, kaarten, invoervelden en actieve modusknop behielden witte vlakken, terwijl de thema's voor de letters lichte kleuren gebruikten. De kaarteditor gebruikt nu de bestaande themakleuren voor panelen en ongeldige invoer. De bladmuziekweergave blijft op de eigen bladstijl gebaseerd.

| Onderdeel | Donker voor | Donker na | Hoog contrast voor | Hoog contrast na |
| --- | ---: | ---: | ---: | ---: |
| Kop van de editor | 1,09:1 | 12,40:1 | 1,00:1 | 17,72:1 |
| Titelveld en geldig akkoord | 1,64:1 | 8,27:1 | 1,32:1 | 13,41:1 |
| Actieve modusknop | 2,07:1 | 6,54:1 | 2,59:1 | 6,84:1 |
| Ongeldige akkoordinvoer | 1,79:1 | 7,82:1 | 1,54:1 | 10,18:1 |
| Toelichting bij ongeldig akkoord | 1,64:1 | 7,59:1 | 1,12:1 | 10,18:1 |

In twee zichtbare Electron-runs op hetzelfde vensterformaat zijn elk 48 kleurcontrasten in de kaart- en tekstmodus gemeten. In de bijgewerkte versie was de laagst gemeten verhouding 5,66:1. De meting gebruikt de berekende tekst- en achtergrondkleuren. Bij de gekleurde kaart met een verloop rapporteert ze de laagste verhouding over de beschikbare kleuren uit het verloop. De nieuwe webversie is apart gebouwd met versie 0.6d.16 en vanuit een geïsoleerd Windows-venster geopend.

- [Uitbreiding bereikbaarheidsregister](run-4/resultaat.json)
- [Voorbeeld Hoog contrast vóór de correctie](voor/contrast-ongeldig-akkoord.png)
- [Voorbeeld Hoog contrast na de correctie](na/contrast-ongeldig-akkoord.png)
- [Meetgegevens vóór de correctie](voor/resultaat.json)
- [Meetgegevens na de correctie](na/resultaat.json)
