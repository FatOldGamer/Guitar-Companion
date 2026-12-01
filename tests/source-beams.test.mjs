import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedPdfTranscription} from '../src/verified-pdf.mjs';
import {scoreToXml} from '../src/export.mjs';
import {parseMusicXml} from '../src/sources.mjs';

test('fresh import of the exact original Baby Brown and Big Butter PDFs keeps their source beam groups',async()=>{
  for(const[hash,expectedNotes,expectedGroups]of[
    ['8c2a527cb51ebc1a031c3bb738beddf71eaeecc496eb02996b10acd7e595472a',348,77],
    ['4660d2d8ef81871edf4e37c25cc84777cac7ad790a3e6433ca6c09e10b41e089',133,23],
  ]){
    const score=verifiedPdfTranscription({},hash,[]);
    assert.equal(score.parts[0].notes.length,expectedNotes);
    const groups=notes=>notes.filter(note=>note.beams?.some(mark=>mark.number===1&&mark.type==='begin')).length;
    assert.equal(groups(score.parts[0].notes),expectedGroups);
    const restored=await parseMusicXml(new TextDecoder().decode(scoreToXml(score)));
    assert.equal(groups(restored.parts[0].notes),expectedGroups);
    assert.equal(restored.parts[0].notes.length,expectedNotes);
  }
});
