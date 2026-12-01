"""Independent expectations read from the four original source-page images."""
import json
from pathlib import Path
import runpy
import unittest

ROOT=Path(__file__).resolve().parents[1]

class SourceGlyphReview(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        runpy.run_path(str(ROOT/'scripts/a4-anastasia.py'),run_name='__main__')

    def audit(self,source):
        return json.loads((ROOT/'test-results/a4-batch/anastasia'/f'{source}-audit.json').read_text('utf-8'))

    def test_all_source_heads_clocks_and_tie_arcs(self):
        expected={
            '035-creole-song-c':(25,93,19,11,28,'Bb'),
            '058-i-know-that-someday-c':(33,91,0,7,26,'Bb'),
            '072-if-you-knew-c':(24,108,2,25,37,'Eb'),
            '109-someday-you-ll-be-sorryc':(32,85,9,11,28,'Eb'),
        }
        for source,(bars,heads,rests,ties,chords,key)in expected.items():
            with self.subTest(source=source):
                audit=self.audit(source);counts=audit['counts']
                self.assertEqual((counts['measures'],counts['noteheads'],counts['rests'],counts['tieStarts'],counts['chords']),
                                 (bars,heads,rests,ties,chords))
                self.assertEqual(counts['tieEnds'],ties)
                self.assertEqual(counts['closedMeasureClocks'],bars)
                self.assertFalse(audit['curvedMarks'])
                self.assertTrue(all(not bar['issues'] for bar in audit['measures']))
                self.assertTrue(all(bar['key']==key for bar in audit['measures']))

    def test_opening_notes_and_the_printed_pickup(self):
        cases=[('035-creole-song-c',[70,74,70,74,74],[1,1,.5,.5,1]),
               ('058-i-know-that-someday-c',[65,67,69],[1,1,1]),
               ('072-if-you-knew-c',[70,72,72,75,75],[.5,.5,.5,.5,2]),
               ('109-someday-you-ll-be-sorryc',[67,70],[2,2])]
        for source,pitches,durations in cases:
            with self.subTest(source=source):
                bar=self.audit(source)['measures'][0]
                self.assertEqual([event['writtenMidi'] for event in bar['events']],pitches)
                self.assertEqual([event['duration'] for event in bar['events']],durations)
        self.assertEqual(self.audit('058-i-know-that-someday-c')['measures'][0]['length'],3)

    def test_if_you_knew_has_two_groups_of_printed_quarter_triplets(self):
        bar=self.audit('072-if-you-knew-c')['measures'][20]
        self.assertEqual(len(bar['events']),6)
        self.assertTrue(all(event.get('tuplet')=={'actual':3,'normal':2} for event in bar['events']))
        self.assertTrue(all(abs(event['duration']-2/3)<1e-8 for event in bar['events']))
        self.assertAlmostEqual(sum(event['duration'] for event in bar['events']),4)

if __name__=='__main__':unittest.main()
