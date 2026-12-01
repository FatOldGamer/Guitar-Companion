import assert from 'node:assert/strict';
import test from 'node:test';
import { sourceReviewIssues } from '../src/source-review.mjs';
import { parseMusicXml } from '../src/sources.mjs';

test('a known rhythm overrun is marked, while valid written accidentals are preserved', async () => {
  const score = await parseMusicXml(`<score-partwise>
    <part-list><score-part id="A"><part-name>Gitaar</part-name></score-part></part-list>
    <part id="A">
      <measure number="1">
        <attributes><divisions>1</divisions><time><beats>3</beats><beat-type>4</beat-type></time></attributes>
        <note><pitch><step>G</step><octave>4</octave></pitch><duration>4</duration></note>
      </measure>
      <measure number="2">
        <note><pitch><step>F</step><alter>1</alter><octave>4</octave></pitch><duration>3</duration></note>
      </measure>
    </part>
  </score-partwise>`, { recognizedPdf: true });

  const issues = sourceReviewIssues(score, 'A');
  assert.deepEqual(issues.map(({ measure }) => measure), [0]);
  assert.match(issues[0].reason, /controleer het ritme/i);
  assert.deepEqual(score.parts[0].notes.map(({ midi, duration }) => [midi, duration]), [[67, 4], [66, 3]]);
});

test('explicit notation contradictions are review signals without changing the imported music', async () => {
  const xml = `<score-partwise>
    <part-list><score-part id="A"><part-name>Gitaar</part-name></score-part></part-list>
    <part id="A">
      <measure number="1">
        <attributes><divisions>3</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
        <note><pitch><step>G</step><octave>4</octave></pitch><duration>6</duration><type>quarter</type></note>
        <note><rest/><duration>6</duration><type>half</type></note>
      </measure>
      <measure number="2">
        <note><pitch><step>F</step><octave>4</octave></pitch><duration>12</duration><type>whole</type><accidental>sharp</accidental></note>
      </measure>
      <measure number="3">
        <note><pitch><step>F</step><octave>4</octave></pitch><duration>2</duration><type>quarter</type><accidental editorial="yes">sharp</accidental>
          <time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification></note>
        <note><rest/><duration>10</duration></note>
      </measure>
    </part>
  </score-partwise>`;
  const score = await parseMusicXml(xml, { recognizedPdf: true });
  const issues = sourceReviewIssues(score, 'A');

  assert.deepEqual(issues.map(({ measure }) => measure), [0, 1]);
  assert.match(issues[0].reason, /nootwaarde en ingelezen duur/);
  assert.match(issues[1].reason, /Voorteken en ingelezen toonhoogte/);
  assert.deepEqual(score.parts[0].notes.map(({ midi, duration }) => [midi, duration]), [[67, 2], [65, 4], [65, 2 / 3]]);
  assert.deepEqual(sourceReviewIssues(await parseMusicXml(xml), 'A'), []);
});
