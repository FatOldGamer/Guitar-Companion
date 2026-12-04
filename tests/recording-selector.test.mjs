import assert from 'node:assert/strict';
import test from 'node:test';
import {PLAYBACK_PRESETS,playbackPreset} from '../src/instruments.mjs';
import {RECORDING_BANKS,recordingBank} from '../src/recording-library.mjs';
import {chooseRecording,recordingChoices,recordingSelection,recordingSelector} from '../src/recording-selector.mjs';
import {recordingSymbolContent} from '../src/recording-symbols.mjs';

test('every named recording has one category, familiar instrument type and unchanged recording name',()=>{
  const menu=recordingChoices('gc:classical-nylon-guitar').categories.filter(row=>row.id!=='generic');
  assert.deepEqual(menu.map(row=>row.label),['Snaarinstrumenten','Blaasinstrumenten','Toetsinstrumenten','Slagwerk','Elektronische instrumenten']);
  const included=menu.flatMap(category=>category.types.flatMap(type=>type.recordings.map(row=>({category:category.id,type:type.id,...row}))));
  assert.deepEqual(included.map(row=>row.id).sort(),RECORDING_BANKS.map(bank=>`gc:${bank.id}`).sort());
  for(const row of included){
    assert.match(row.type,/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.deepEqual(recordingSelection(row.id),{category:row.category,type:row.type,presetId:row.id,bank:row.bank});
    assert.equal(row.label,row.bank.name);
  }
  for(const [id,category,type] of [
    ['classical-nylon-guitar-pick','strings','gitaar'],['violin-pizzicato','strings','viool'],
    ['recorder-alto','wind','blokfluit'],['alto-sax-eb-vibrato','wind','saxofoon'],
    ['pipe-organ','keys','orgel'],['grand-piano-kawai','keys','piano'],
    ['acoustic-jazz-drum-kit','percussion','drumstel'],['fm-electric-piano','electronic','fm-synthesizer'],
  ]){
    const selected=recordingSelection(`gc:${id}`);
    assert.deepEqual([selected.category,selected.type],[category,type],selected.bank.name);
  }
});

test('three visible lists keep the exact older preset selected for an unchanged Apply',()=>{
  const {selected,categories}=recordingChoices(24);
  assert.equal(selected.presetId,'0:0:24:0');
  assert.equal(selected.bank.id,'classical-nylon-guitar');
  const guitar=categories.find(row=>row.id==='strings').types.find(row=>row.id==='gitaar');
  assert.equal(guitar.recordings.filter(row=>row.bank===selected.bank).length,1);
  const markup=recordingSelector(24);
  assert.deepEqual([...markup.matchAll(/data-recording-list="([a-z]+)"/g)].map(match=>match[1]),['category','type','recording']);
  assert.doesNotMatch(markup,/<(?:select|option)\b/);
  assert.match(markup,/data-recording-choice="0:0:24:0" aria-pressed="true" tabindex="0"><svg.*?<span>Klassieke gitaar · nylon<\/span>/);
  assert.match(markup,/type="hidden" name="instrumentPreset" value="0:0:24:0"/);
  assert.match(recordingSelector(3),/data-recording-choice="legacy" aria-pressed="true" tabindex="0"/);
  assert.match(recordingSelector(3),/data-recording-choice="0:0:3:0" aria-pressed="true" tabindex="0"/);
  assert.doesNotMatch(markup,/data-recording-choice="saxofoon"/);
  assert.match(recordingSelector(24,{label:'<opname>'}),/&lt;opname&gt;/);
});

test('selection cascades only through the chosen category, type and recordings',()=>{
  const {categories,selected}=recordingChoices(24);
  assert.equal(chooseRecording(categories,selected,'type','saxofoon'),selected);
  assert.equal(chooseRecording(categories,selected,'category','strings'),selected);
  let choice=chooseRecording(categories,selected,'category','wind');
  assert.equal(recordingSelection(choice.presetId).category,'wind');
  choice=chooseRecording(categories,choice,'type','saxofoon');
  assert.equal(recordingSelection(choice.presetId).type,'saxofoon');
  assert.equal(chooseRecording(categories,choice,'recording','gc:classical-nylon-guitar'),choice);
  choice=chooseRecording(categories,choice,'recording','gc:alto-sax-eb-vibrato');
  assert.equal(choice.presetId,'gc:alto-sax-eb-vibrato');
  choice=chooseRecording(categories,choice,'category','strings');
  choice=chooseRecording(categories,choice,'type','gitaar');
  assert.equal(choice.presetId,'0:0:24:0');
});

test('every instrument type has its own silhouette and sibling recordings have distinct depictions',()=>{
  const {categories}=recordingChoices('gc:classical-nylon-guitar');
  const familyIcons=categories.map(category=>recordingSymbolContent('category',category.id));
  assert.equal(new Set(familyIcons).size,categories.length);
  for(const [index,category] of categories.entries()){
    if(category.id==='generic')continue;
    const icons=category.types.map(type=>recordingSymbolContent('type',category.id,type.id));
    assert.ok(!icons.includes(familyIcons[index]),category.label);
    assert.equal(new Set(icons).size,category.types.length,category.label);
    for(const type of category.types){
      const recordings=type.recordings.map(row=>recordingSymbolContent('recording',category.id,type.id,row.bank));
      assert.equal(new Set(recordings).size,type.recordings.length,type.label);
    }
  }
  const nylon=recordingSymbolContent('recording','strings','gitaar',{id:'classical-nylon-guitar'});
  const newTake=recordingSymbolContent('recording','strings','gitaar',{id:'new-nylon-take',techniqueOf:'classical-nylon-guitar',technique:'staccato'});
  assert.ok(newTake.startsWith(`${nylon}<g`));
  assert.match(recordingSymbolContent('recording','strings','gitaar',{id:'twelve-string-guitar'}),/>12<\/text>/);
  assert.notEqual(recordingSymbolContent('type','strings','luit'),nylon);
});

test('all MS Basic patches are an explicit general sound choice, separate from recordings and from missing sound',()=>{
  const missing='gc:opname-uit-oud-project';
  const {selected,categories}=recordingChoices(missing);
  assert.equal(selected.category,'legacy');
  assert.match(recordingSelector(missing),/data-recording-kind="unavailable"/);
  assert.match(categories.at(-1).types[0].recordings[0].label,/geen opname/);
  const basic=categories.find(row=>row.id==='generic');
  const tones=basic.types.flatMap(type=>type.recordings);
  assert.equal(tones.length,PLAYBACK_PRESETS.length);
  for(const [index,preset] of PLAYBACK_PRESETS.entries()){
    const id=`ms-basic:${preset.id}`;
    const explicit=playbackPreset(id);
    assert.deepEqual([explicit.bankMSB,explicit.bankLSB,explicit.program,explicit.isDrum],
      [preset.bankMSB,preset.bankLSB,preset.program,preset.isDrum],`MS Basic patch ${index}`);
    assert.equal(explicit.generic,true);
    assert.ok(tones.some(row=>row.id===id));
    assert.equal(recordingBank(explicit),undefined);
  }
  const guitar=recordingChoices('gc:classical-nylon-guitar');
  const generic=chooseRecording(guitar.categories,guitar.selected,'category','generic');
  assert.equal(generic.presetId,'ms-basic:0:0:24:0');
  assert.match(recordingSelector(generic.presetId),/data-recording-kind="generic"/);
  assert.match(recordingSelector(generic.presetId),/aria-label="Klank"/);
  assert.equal(recordingSelection('0:0:24:0').bank.id,'classical-nylon-guitar');
});
