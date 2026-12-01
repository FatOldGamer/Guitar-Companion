"""The vector reader is checked against an independently handwritten edition.
Run with the bundled Python that provides pdfplumber.
"""
import importlib.util
import json
import unittest
from types import SimpleNamespace
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('a4_vector',ROOT/'scripts/a4-vector.py')
vector=importlib.util.module_from_spec(spec);spec.loader.exec_module(vector)
SOURCE=Path('C:/Users/willi/Music/Gumbo Jazzband/A4/Big butter and egg man C.pdf')
REFERENCE=ROOT/'test-results/big-butter-check/source-reference.json'


@unittest.skipUnless(SOURCE.exists() and REFERENCE.exists(),'Independent source fixture is local to this repertoire audit')
class VectorSourceTest(unittest.TestCase):
    def test_source_cues_and_navigation_are_not_chord_names(self):
        source=SOURCE.with_name("That's a plenty C.pdf")
        data=json.loads((ROOT/'test-results/a4-batch/outlines-tolerant/symbol-evidence.json').read_text(encoding='utf8'))
        outline=next(file for file in data['files']if file['name']==source.name)
        aliases=json.loads((ROOT/'test-results/a4-batch/chord-aliases/font-normalization.json').read_text(encoding='utf8'))
        family=next(file for file in aliases['files']if file['name']==source.name)
        audit=vector.extract(source,outline,family)
        self.assertEqual(audit['counts']['chords'],49)
        self.assertEqual(audit['counts']['noteheads'],308)
        self.assertEqual(audit['counts']['sourceNoteheadGlyphs'],308)
        for bar in audit['measures']:
            for chord in bar['chords']:
                self.assertFalse(chord['symbol']in ['A)','B)','C)','D)','E)'])
                self.assertTrue(vector.valid_chord(chord['symbol']))

    def test_polyphonic_ties_use_actual_contact_time_instead_of_list_adjacency(self):
        audit=vector.extract(SOURCE.with_name('If I could be with you C.pdf'))
        self.assertEqual(audit['counts']['noteheads'],157)
        self.assertEqual(audit['counts']['tieStarts'],28)
        self.assertEqual(audit['counts']['tieEnds'],28)
        self.assertEqual(audit['curvedMarks'],[])
        group=[e for e in audit['measures'][22]['events']if e.get('tieStart')]
        self.assertEqual(len(group),3)
        self.assertEqual(len({e['offset']for e in group}),1)

    def test_ledger_heads_belong_to_the_staff_grid_they_fit_and_are_never_duplicated(self):
        audit=vector.extract(SOURCE.with_name('Some of these days C.pdf'))
        self.assertEqual(audit['counts']['sourceNoteheadGlyphs'],220)
        self.assertEqual(audit['counts']['noteheads'],220)
        self.assertEqual(audit['counts']['closedMeasureClocks'],57)
        self.assertEqual([(bar['number'],bar['durationSum'])for bar in audit['measures']if bar['issues']],[(8,3)])

    def test_four_printed_intro_rest_bars_keep_their_key_and_are_not_an_empty_header(self):
        source=SOURCE.with_name('Zonky C.pdf')
        supplements=json.loads((ROOT/'test-results/a4-batch/outlines-tolerant/symbol-evidence.json').read_text(encoding='utf8'))
        outline=next(file for file in supplements['files']if file['name']==source.name)
        audit=vector.extract(source,outline)
        self.assertEqual(audit['counts']['measures'],30)
        self.assertEqual(audit['counts']['closedMeasureClocks'],30)
        self.assertEqual(audit['counts']['noteheads'],109)
        self.assertEqual(audit['measures'][0]['key'],'Ab')
        for bar in audit['measures'][:4]:
            self.assertEqual(len(bar['events']),1)
            self.assertTrue(bar['events'][0]['rest'])
            self.assertEqual(bar['events'][0]['duration'],4)

    def test_basin_street_retains_all_thirty_source_chords_and_separates_tight_roots(self):
        source=SOURCE.with_name('Basinstreetblues C.pdf')
        audit=vector.extract(source)
        expected=['Bb','Cm7','C#dim','Bb','Bb','F+7','Bb','Bb7','Eb','Gb7(b5)',
                  'Bb','F7','Bb','Bb','D7','G7','C7','F7','Bb','Dbdim',
                  'Cm7','F7','Bb','D7','G7','7','F7','Bb','Eb','Bb']
        self.assertEqual([chord['symbol'] for bar in audit['measures'] for chord in bar['chords']],expected)
        self.assertEqual(audit['counts']['noteheads'],138)
        self.assertEqual(audit['counts']['sourceNoteheadGlyphs'],138)

    def test_long_source_curves_are_never_dropped_by_a_height_cutoff(self):
        for name in ['058-i-know-that-someday-c','109-someday-you-ll-be-sorryc']:
            raw=json.loads((ROOT/'test-results/a4-batch/anastasia'/f'{name}-raw.json').read_text(encoding='utf8'))
            page=SimpleNamespace(**raw['pages'][0])
            staff={'top':page.height,'bottom':0,'spacing':6}
            curves=vector.source_curves(page,staff)
            printed=[c for c in page.curves if any(segment[0]=='c' for segment in c.get('path',[]))]
            self.assertTrue(any(c['height']>6*.8 for c in printed),name)
            components=[c for curve in curves for c in curve['sourceComponents']]
            self.assertEqual(len(components),len(printed),name)
            self.assertEqual(sorted((c['x0'],c['x1'])for c in components),
                             sorted((round(c['x0'],5),round(c['x1'],5))for c in printed),name)

    def test_every_printed_event_and_chord_matches_the_independent_transcription(self):
        audit=vector.extract(SOURCE)
        reference=json.loads(REFERENCE.read_text(encoding='utf8'))
        self.assertEqual(audit['source']['sha256'],reference['sourceSha256'])
        self.assertEqual(audit['counts']['measures'],36)
        self.assertEqual(audit['counts']['noteheads'],133)
        self.assertEqual(audit['counts']['rests'],5)
        self.assertEqual(audit['counts']['closedMeasureClocks'],36)
        self.assertEqual(audit['counts']['tieStarts'],26)
        self.assertEqual(audit['counts']['tieEnds'],26)
        self.assertEqual(audit['counts']['chords'],28)
        self.assertEqual(audit['curvedMarks'],[])
        for actual,expected in zip(audit['measures'],reference['measures']):
            self.assertEqual(actual['number'],expected['number'])
            self.assertEqual(len(actual['events']),len(expected['events']))
            for note,printed in zip(actual['events'],expected['events']):
                self.assertEqual(note.get('writtenMidi'),printed.get('midi'))
                self.assertAlmostEqual(note['offset'],printed['onset'])
                self.assertAlmostEqual(note['duration'],printed['duration'])
                self.assertEqual(bool(note.get('rest')),bool(printed.get('rest')))
                self.assertEqual(bool(note.get('tieStart')),bool(printed.get('tieStart')))
                self.assertEqual(bool(note.get('tieEnd')),bool(printed.get('tieEnd')))
            self.assertEqual([(c['offset'],c['symbol']) for c in actual['chords']],
                             [(c['onset'],c['symbol']) for c in expected['chords']])
        native=vector.build_score(audit)
        self.assertEqual(native['parts'][0]['notes'][0]['midi'],57)
        self.assertEqual(native['parts'][0]['notes'][0]['sourceWrittenMidi'],69)
        self.assertEqual(native['parts'][0]['notes'][0]['spelling'],{'step':'A','alter':0,'octave':3})
        self.assertTrue(native['recognition']['reviewRequired'])
        self.assertFalse(native['recognition']['sourceVerified'])


if __name__=='__main__':unittest.main()
