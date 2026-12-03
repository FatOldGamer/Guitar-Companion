import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import helper from '../desktop/pdf-chords.cjs';

const { recoverPdfChords } = helper;
const staff = Array.from({ length:5 },(_,index) => `20 ${220+5*index} m 300 ${220+5*index} l S`).join('\n');
const mark = (symbol,x,y,font='F1') => `BT /${font} 12 Tf 1 0 0 1 ${x} ${y} Tm (${symbol}) Tj ET`;

function vectorPdf(content) {
  const bodies = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 350 330] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>',
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = bodies.map((body,index) => {
    const at = Buffer.byteLength(pdf);
    pdf += `${index+1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 7\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10,'0')} 00000 n \n`).join('')}`;
  return Buffer.from(pdf+`trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
}

const note = (x,beats) => `<note default-x="${x}"><pitch><step>C</step><octave>4</octave></pitch><duration>${beats}</duration></note>`;
const score = `<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Lead</part-name></score-part></part-list><part id="P1">
  <measure number="1" width="280"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>${note(44,2)}${note(162,2)}</measure>
  <measure number="2" width="280">${note(32,2)}${note(156,2)}</measure></part></score-partwise>`;

async function exercise(content,xml=score,options={}) {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(),'guitarist-pdf-chord-test-'));
  const inputPath = path.join(temp,'source.pdf'), resultPath = path.join(temp,'recognized.musicxml');
  try {
    await Promise.all([fs.writeFile(inputPath,vectorPdf(content)),fs.writeFile(resultPath,xml)]);
    return await recoverPdfChords({ inputPath,resultPath,selectedPages:[1],...options });
  } finally {
    await Promise.all([fs.unlink(inputPath).catch(()=>{}),fs.unlink(resultPath).catch(()=>{})]);
    await fs.rmdir(temp);
  }
}

test('reads vector chord names and links them to their recognized measure geometry', async () => {
  const result = await exercise([staff,mark('Bb',38,258),mark('F',97,258),mark('7',105,258,'F2'),mark('7',172,258,'F2'),mark('Collectief',200,258),mark('C6/9/G',231,258)].join('\n'));
  assert.deepEqual(result.parts,[{ partId:'P1',complete:false,chords:[
    { measureIndex:0,offset:0,symbol:'Bb' },{ measureIndex:0,offset:2,symbol:'F7' },
    { measureIndex:1,offset:0,symbol:'7',shorthand:true },{ measureIndex:1,offset:2,symbol:'C6/9/G' },
  ] }]);
});

test('leaves unsupported geometry and multiple possible parts without inferred chords', async () => {
  const unanchored = await exercise(mark('Bb',38,258));
  assert.deepEqual(unanchored,{ parts:[],warnings:[],header:{} });
  const multipart = score.replace('</score-partwise>','<part id="P2"/></score-partwise>');
  const result = await exercise([staff,mark('Bb',38,258)].join('\n'),multipart);
  assert.deepEqual(result,{ parts:[],warnings:[],header:{} });
});

test('exact source measure rectangles require the drawn barline endpoints in the original PDF', async () => {
  const edge = x => `${x} 220 m ${x} 240 l S`;
  const original = [staff,edge(160),edge(300)].join('\n');
  const result = await exercise(original);
  assert.equal(result.positions.partId,'P1');
  assert.deepEqual(result.positions.measures.map(({measureIndex,page,left,right})=>[measureIndex,page,left*350,right*350]),
    [[0,1,20,160],[1,1,160,300]]);
  assert.equal((await exercise(original+'\n'+edge(230))).positions,undefined);
  assert.equal((await exercise([staff,edge(300)].join('\n'))).positions,undefined);
});

test('joins exact one- and three-beat fragments only between supported vector boundaries', async () => {
  const fragments = score.replace('<measure number="2" width="280">'+note(32,2)+note(156,2)+'</measure>',
    `<measure number="2" width="80">${note(26,1)}</measure><measure number="3" width="200">${note(26,3)}</measure>`);
  const edge = x => `${x} 220 m ${x} 240 l S`;
  const contents = [staff,edge(160),edge(300),mark('Bb',38,258)];
  const evidence = await exercise(contents.join('\n'),fragments);
  assert.deepEqual(evidence.joins,[{ firstIndex:1,splitBeat:1,length:4 }]);
  assert.equal((await exercise([...contents,edge(200)].join('\n'),fragments)).joins,undefined);
  assert.equal((await exercise(contents.filter(line=>line!==edge(160)).join('\n'),fragments)).joins,undefined);
  assert.equal((await exercise(contents.join('\n'),fragments.replace(note(26,3),note(26,2)))).joins,undefined);
  assert.equal((await exercise(contents.join('\n'),fragments.replace(note(26,1),note(26,1)+'<barline location="right"><repeat direction="backward"/></barline>'))).joins,undefined);
});
