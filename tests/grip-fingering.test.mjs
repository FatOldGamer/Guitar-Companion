import test from 'node:test';
import assert from 'node:assert/strict';
import {gripPositions,suggestGripFingers,validateGripFingers} from '../src/grip-fingering.mjs';
import {chordGripPreview,neckPositionPicker} from '../src/chord-inspector.mjs';

const tuning=[40,45,50,55,59,64];
const grip=frets=>frets.flatMap((fret,index)=>fret==null?[]:[{string:6-index,fret,midi:tuning[index]+fret,role:'accompaniment'}]);

test('open C finger suggestions preserve every pitch and position and leave open strings unfingered',()=>{
  const notes=grip([null,3,2,0,1,0]),before=structuredClone(notes);
  const result=suggestGripFingers(notes);
  assert.equal(result.status,'suggestion');
  assert.deepEqual(result.fingers,{2:1,4:2,5:3});
  assert.deepEqual(result.barres,[]);
  assert.equal(validateGripFingers(notes,result.fingers).valid,true);
  assert.deepEqual(notes,before);
});

test('six-string F needs an honest mechanically checked barré and no fifth finger',()=>{
  const notes=grip([1,3,3,2,1,1]);
  const result=suggestGripFingers(notes);
  assert.equal(result.status,'suggestion');
  assert.equal(validateGripFingers(notes,result.fingers).valid,true);
  assert.ok(result.barres.some(row=>row.fret===1&&row.fromString===6&&row.toString===1));
  assert.ok(Object.values(result.fingers).every(finger=>finger>=1&&finger<=4));
  assert.match(result.message,/Controleer zelf/);
});

test('barre cannot conceal an open or muted intervening string; manual conflicts fail visibly',()=>{
  const withOpen=grip([null,2,0,2,null,null]);
  const withMuted=grip([null,2,null,2,null,null]);
  for(const notes of [withOpen,withMuted]) {
    assert.equal(validateGripFingers(notes,{5:1,3:1}).valid,false);
    const result=suggestGripFingers(notes);
    assert.notEqual(result.fingers[5],result.fingers[3]);
    assert.deepEqual(result.barres,[]);
  }
  const c=grip([null,3,2,0,1,0]);
  for(const manualFingers of [{5:1,4:1},{3:1},{7:2},{2:5},{2:1.5},{2:3,4:1}]) {
    const result=suggestGripFingers(c,{manualFingers});
    assert.equal(result.status,'unavailable',JSON.stringify(manualFingers));
    assert.deepEqual(result.fingers,{});
  }
});

test('manual ring/pink alternative is respected without moving notes; reset returns conventional suggestion',()=>{
  const notes=grip([0,2,2,0,0,0]);
  const result=suggestGripFingers(notes,{manualFingers:{5:3,4:4}});
  assert.equal(result.status,'manual');
  assert.deepEqual(result.fingers,{5:3,4:4});
  assert.equal(validateGripFingers(notes,result.fingers).valid,true);
  assert.equal(suggestGripFingers(notes).status,'suggestion');
});

test('capo and nonstandard tuning validate concert pitch, while ambiguous or wide source grips get no invented fingers',()=>{
  const notes=grip([null,3,2,0,1,0]).map(note=>({...note,midi:note.midi+2}));
  assert.equal(suggestGripFingers(notes,{capo:2}).status,'suggestion');
  assert.equal(suggestGripFingers(notes).status,'unavailable');
  const dropD=[38,45,50,55,59,64];
  assert.deepEqual(gripPositions([{string:6,fret:0,midi:38,role:'accompaniment'}],{tuning:dropD}),[{string:6,fret:0,midi:38}]);
  const wide=grip([1,null,null,null,null,9]);
  assert.equal(suggestGripFingers(wide).status,'unavailable');
  const contradictory=[...grip([null,3,null,null,null,null]),...grip([null,4,null,null,null,null])];
  assert.equal(suggestGripFingers(contradictory).status,'unavailable');
});

test('interactive grip uses finger digits with manual controls while legacy static preview keeps frets',()=>{
  const notes=grip([null,3,2,0,1,0]);
  const html=chordGripPreview({symbol:'C',notes,interactive:true,neckPosition:6});
  assert.match(html,/data-fret-string="5" data-fret="3" data-finger="3"/);
  assert.match(html,/data-finger-string="5"/);
  assert.match(html,/data-action="neck-position:6"[^>]*aria-pressed="true"/);
  assert.match(html,/De frets en gespeelde tonen blijven gelijk/);
  assert.match(html,/de frets staan hieronder/);
  const staticHtml=chordGripPreview({symbol:'C',notes});
  assert.doesNotMatch(staticHtml,/data-finger-string|data-action="neck-position/);
  assert.match(staticHtml,/de frets aan/);
});

test('neck input is bounded by actual capo and max fret, and selected impossible preference remains explicit',()=>{
  const picker=neckPositionPicker({value:18,capo:12,maxFret:24,scope:'global'});
  assert.equal((picker.match(/class="neck-fret"/g)||[]).length,12);
  assert.match(picker,/data-neck-scope="global"/);
  assert.match(picker,/buiten het beschikbare halsgebied/);
  assert.match(picker,/max="12"/);
  assert.match(picker,/Frets tellen vanaf de capo op fret 12/);
  assert.doesNotMatch(neckPositionPicker({maxFret:0}),/class="neck-fret"/);
});

test('mixed box-selected neck positions remain neutral until the user chooses one',()=>{
  const html=neckPositionPicker({value:'mixed',scope:'selection'});
  assert.doesNotMatch(html,/aria-pressed="true"/);
  assert.match(html,/value="" placeholder="Verschillend"/);
  assert.match(html,/Verschillende halsposities in deze selectie/);
});
