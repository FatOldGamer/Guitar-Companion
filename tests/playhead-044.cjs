'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

async function runPlayhead({report,step,evaluate,until,action,click,fill,openProject,switchPart,screenshot,parseProject,resize}) {
  const file=process.argv.find(arg=>arg.startsWith('--multitrack-project='))?.slice('--multitrack-project='.length);
  assert.ok(file&&path.isAbsolute(file),'Gebruik het absolute pad naar de Antibes-werkmap.');
  const original=await fs.readFile(file);
  const parts=parseProject(new Uint8Array(original)).score.parts;
  const partCursor='#sheet .score-playhead';
  const allCursor='#ensemble-sheet .score-playhead';
  const query=selector=>`document.querySelector(${JSON.stringify(selector)})`;
  async function moving(selector){
    const cursor=query(selector);
    const read=`${cursor}?.style.transform`;
    const before=await until(read,'de blauwe afspeellijn');
    const after=await until(`(()=>{const x=${read};return x&&x!==${JSON.stringify(before)}?x:null;})()`,'de afspeellijn beweegt');
    assert.match(after,/translateX\(/);
    return {before,after};
  }

  await step('Lopende lijn op noten en TAB; overschakelen naar alle partijen tijdens het spelen',async()=>{
    await resize(1440,785);
    await openProject(file);
    await switchPart(parts[0].id);
    await action('transport-play');
    const solo=await moving(partCursor);
    await screenshot('01-afspeellijn-gitaar.png');
    await action('ensemble-view');
    const ensemble=await moving(allCursor);
    const group=await evaluate(`(()=>{
      const marker=${query(allCursor)},system=marker.closest('.ensemble-system');
      const rows=[...system.querySelectorAll('.ensemble-track')];
      const line=marker.getBoundingClientRect(),view=document.querySelector('#ensemble-view').getBoundingClientRect();
      return {names:rows.map(row=>row.getAttribute('aria-label')),top:line.top,bottom:line.bottom,
        first:rows[0].getBoundingClientRect().top,last:rows.at(-1).getBoundingClientRect().bottom,
        markers:document.querySelectorAll('.score-playhead').length,partHidden:document.querySelector('#paper-view').hidden,
        viewTop:view.top,viewBottom:view.bottom};
    })()`);
    assert.deepEqual(group.names,parts.map(part=>part.name));
    assert.equal(group.markers,1);
    assert.equal(group.partHidden,true);
    assert.ok(group.top<=group.first&&group.bottom>=group.last-1,'Dezelfde lijn doorloopt alle vier de partijen.');
    assert.ok(group.first>=group.viewTop&&group.last<=group.viewBottom,'De vier partijen passen tegelijk bij een raamhoogte van 785 pixels.');
    report.cursor={solo,ensemble,group};
    await screenshot('02-afspeellijn-alle-partijen.png');
    await resize(1440,970);
    await until(`Boolean(${query('.ensemble-stack:not([data-ensemble-compact]) .score-playhead')})`,'ruimere notatie bij een groter venster');
    await resize(1440,620);
    await until(`Boolean(${query('.ensemble-stack[data-ensemble-compact] .score-playhead')})`,'compacte notatie bij minimale vensterhoogte zonder afspelen te onderbreken');
    await action('part-switch:'+encodeURIComponent(parts[0].id));
    await moving(partCursor);
    await click('#transport-stop');
    await until(`!${query('.score-playhead')}&&!${query('[data-playing]')}`,'Stop haalt de lijn weg');
  });

  await step('In de gezamenlijke partituur kiezen waar het afspelen begint',async()=>{
    await action('ensemble-view');
    await click('#ensemble-sheet [data-ensemble-select-measure="1"]');
    await until(`${query('.transport-range')}.textContent.includes('Maat 2')`,'alleen maat 2 geselecteerd');
    await action('transport-play');
    await until(`Boolean(${query('[data-ensemble-measure="2"] .score-playhead')})`,'afspelen begint bij maat 2');
    await click('#transport-stop');
    assert.deepEqual(await fs.readFile(file),original);
  });

  await step('Zichtbare telling vóór en tijdens het spelen met eigen instrumentopnamen',async()=>{
    const countIn='.transport-bar [data-action="tempo-countin"]';
    if(await evaluate(`${query(countIn)}.getAttribute('aria-pressed')==='false'`))await click(countIn);
    await action('transport-play');
    await until(`${query('#transport-position')}.textContent.startsWith('Vooraf aftellen')&&document.querySelectorAll('#transport-beats i').length===4&&Boolean(${query('#transport-beats [data-current]')})`,'vier zichtbare tellen tijdens het aftellen');
    assert.equal(await evaluate(`Boolean(${query(allCursor)})`),false,'De afspeellijn blijft staan tot de muziek begint.');
    await until(`Boolean(${query(allCursor)})&&Boolean(${query('#transport-beats [data-current]')})`,'de blauwe lijn en metronoom tellen samen');
    const activeBank=await evaluate(`window.multitrackQa?.runs.at(-1)?.banks`);
    if(activeBank){
      assert.deepEqual([...activeBank].sort(),['alto-sax-eb','classical-nylon-guitar','tenor-trombone','trumpet-bb']);
      report.instrumentBanks=activeBank;
    }
    await click('#transport-stop');
    await until(`!${query('#transport-beats [data-current]')}`,'de metronoomtelling stopt');
    assert.deepEqual(await fs.readFile(file),original);
  });

  await step('Metronoomknop past de klik afzonderlijk van de noten en het tempo aan',async()=>{
    const countIn='.transport-bar [data-action="tempo-countin"]';
    if(await evaluate(`${query(countIn)}.getAttribute('aria-pressed')==='true'`))await click(countIn);
    const input='#tool-panel [name="clickOffsetMs"]';
    await action('ribbon:tempo');
    await click('#tool-panel .metronome-options summary');
    await until(`${query(input)}?.closest('details').open`,'klikcorrectie onder Tempo geopend');
    assert.equal(await evaluate(`Number(${query(input)}.value)`),0);
    const startTempo=await evaluate(`Number(${query('[name="transportBpm"]')}.value)`);
    async function measureOffset(){
      await action('transport-play');
      await until(`Boolean(${query(allCursor)})&&Boolean(${query('#transport-beats [data-current]')})`,'noten en metronoom worden afgespeeld');
      const relative=await evaluate(`(()=>{
        const run=window.multitrackQa?.runs.at(-1);
        if(!run)return null;
        const note=run.midi.find(event=>event.kind===144&&event.velocity>0);
        return note&&Number.isFinite(run.clicks[0])?(run.clicks[0]-note.time)*1000:null;
      })()`);
      await click('#transport-stop');
      return relative;
    }
    const originalOffset=await measureOffset();
    await fill(input,'30','Enter');
    assert.equal(await evaluate(`Number(${query(input)}.value)`),30);
    assert.equal(await evaluate(`Number(${query('[name="transportBpm"]')}.value)`),startTempo);
    const shiftedOffset=await measureOffset();
    if(originalOffset!==null&&shiftedOffset!==null)assert.ok(Math.abs(shiftedOffset-originalOffset-30)<1,'De klik schuift precies 30 ms ten opzichte van dezelfde noot.');
    report.clickAdjustment={originalOffset,shiftedOffset};
    await action('click-alignment-reset');
    assert.equal(await evaluate(`Number(${query(input)}.value)`),0);
    assert.deepEqual(await fs.readFile(file),original);
  });
}

module.exports = {runPlayhead};
