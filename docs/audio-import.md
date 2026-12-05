# Een opname omzetten naar bladmuziek

Open via **Stuk → Openen** een WAV-, MP3-, FLAC-, M4A-, AAC-, OGG- of Opus-bestand. Geef desgewenst het tempo en de maatsoort op en kies **Maak bladmuziek**. Als je het tempo leeg laat, schat Guitarist Companion het kwartnoottempo uit de gevonden inzetten. De maatsoort begint op 4/4. Je kunt beide aanpassen.

De audioherkenner schat toonhoogten, inzetten, duur, instrumenttypen en slagwerk. Guitarist Companion zet die uitkomst om in bewerkbare noten en maatstrepen. In de werkruimte kun je partijen hernoemen, instrumenten en noten corrigeren en de muziek per partij exporteren. De omzetting kan op elk moment worden geannuleerd. Het bronbestand blijft beschikbaar op zijn oorspronkelijke locatie.

## Grenzen van de herkenning

De indeling in partijen is een schatting. Vergelijk elke partij aan de opname. Een partij kan noten van meerdere instrumenten bevatten. Spelers met een vergelijkbare klank kunnen in dezelfde partij terechtkomen. Het resultaat beschrijft de gevonden noten per partij. De import levert geen afzonderlijke geluidsopnamen per instrument op.

De notatie rondt inzetten en nootduren af op zestienden. Controleer kleine versieringen, triolen, opmaten en passages met tempowisselingen extra. Voor de eerste maatindeling gebruikt de import één gekozen of geschat tempo en één maatsoort. Een bestand mag maximaal 160 MB en twaalf minuten lang zijn.

## Lokale herkenning

De Windows-portable bevat audio.cpp 0.9.7 en de Dettato-gewichten. Op ondersteunde hardware kan de herkenner Vulkan gebruiken. De runtime ondersteunt ook CPU-uitvoering. De opname wordt verwerkt op de eigen computer. Voor de portable is geen losse Python-installatie of online modeldownload nodig.

Bronnen, licentieteksten en SHA-256-controlesommen staan in `resources/audio-transcription`. Voor een nieuwe ontwikkelinstallatie maakt `scripts/prepare-audio-engine.ps1` de gecontroleerde bundel klaar in `.local/audio-transcription/runtime`.

[Dettato en modelbeperkingen](https://github.com/kobimusic/dettato) · [audio.cpp 0.9.7](https://github.com/0xShug0/audio.cpp/releases/tag/v0.9.7)
