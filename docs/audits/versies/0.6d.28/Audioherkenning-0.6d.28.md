# Audioherkenning in Guitarist Companion 0.6d.28

## Verwerking van de MP3-audit

- Eén lokale Dettato-opdracht verwerkt de mix en de beschikbare extra sporen. Bij de rockproef waren dat de mix en drie SCNet-lagen. De orkestproef gebruikte de mix en twee stereoaanzichten. De solo gebruikte één analyse. Annuleren stopt de opdracht.
- Het `.guitarist`-project bewaart de ruwe begin- en eindtijden in bronseconden, met toonhoogte, aanslagsterkte en de oorspronkelijke tracktoewijzing. Deze ruwe gegevens staan los van de bewerkbare notatie. De Windows-proeven vergelijken de hash vóór en na een notenbewerking, ongedaan maken, opslaan en heropenen.
- Bij automatische rockmaatdetectie kunnen terugkerende melodische accenten ontbrekende slagwerkslagen helpen opvangen. De controle gebruikt afzonderlijke 6/8- en 3/4-patronen. MIDI bewaart bij 6/8 de maatsoort en de gepunte kwartnoot als metronoompuls.

## Verificatie op Windows

1.130 codetests zijn geslaagd. Alle 9 importproeven draaiden zichtbaar op dezelfde portable, met SHA-256 `cd4d7633c74671aa577c4c74a569f315378e281490adda02f26c696b97298920`.

| Proef | Analyses in één sessie | PDF’s | MIDI’s |
| --- | ---: | ---: | ---: |
| Rock in 6/8 | 4 | 2 | 2 |
| Rock met wisselende maatsoorten | 4 | 3 | 3 |
| Orkest | 3 | 4 | 4 |
| Soloviool | 1 | 1 | 1 |
| Soloviool met opgegeven eerste tel | 1 | 1 | 1 |
| MP3 en annuleren | 1 | 2 | 2 |
| WAV | 1 | 2 | 2 |
| WAV met meerdere partijen | 1 | 5 | 5 |
| Bach, echte vioolopname | 1 | 1 | 1 |

De 6/8-MP3 werd automatisch herkend in twee groepen van drie achtsten. De eerste volle maat startte 10,45 ms later dan in de referentie. De proef vond 7 volle maten. De laatste maat bleef gedeeltelijk. De maatsoort staat in beide PDF’s en MIDI’s en de ruwe gegevens bleven ongewijzigd bij heropenen. Binnen 80 ms kwamen 78 van de 137 referentie-inzetten overeen in toonhoogte en inzet. De scheiding leverde daarbij 2 partijen op.

De proefopnamen hebben bekende partijen en maatgrenzen. De rapporten onderscheiden het succesvol maken van de exports van de gemeten noot- en instrumentherkenning. De echte vioolopname is een CC0-fragment van de *Allemanda* uit Bachs BWV 1004. De vijf YouTube-uitvoeringen uit de audit zijn voor deze release niet als referentietoets gebruikt.

Deze release levert de gedeelde verwerking, het bewaren van de ruwe inzetten en de correctie voor 6/8. Analyse in hervatbare blokken voor concertopnamen en verdere training van instrument- en slagwerkherkenning staan nog in de MP3-audit.

[MP3-audit 0.6d.27](../../MP3-audit-0.6d.27/Code-audit%20MP3-herkenning%200.6d.27.md) · [Windows-manifest](verification/windows/step0-portable-manifest.json)
