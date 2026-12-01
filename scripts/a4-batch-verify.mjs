import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {parseProject} from '../src/project.mjs';
import {arrangeScore} from '../src/arrangement.mjs';
import {parseMusicXml,parseMidi} from '../src/sources.mjs';
import {performedScoreTiming} from '../src/practice.mjs';
const root=path.resolve(import.meta.dirname,'..');
const option=(name,fallback)=>process.argv.find(value=>value.startsWith(`--${name}=`))?.slice(name.length+3)??fallback;
const directory=path.resolve(option('exports',path.join(root,'test-results/a4-batch/exports')));
const manifest=JSON.parse(await fs.readFile(path.join(directory,'manifest.json'),'utf8'));
const require=createRequire(import.meta.url);
const {getDocument}=await import(pathToFileURL(require.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
const q=value=>Math.round(value*1e6)/1e6;
const notes=rows=>rows.map(note=>[q(note.beat),q(note.duration),note.midi]).sort((a,b)=>a[0]-b[0]||a[2]-b[2]||a[1]-b[1]);
const harmonies=rows=>rows.map(chord=>[q(chord.beat),String(chord.symbol).replaceAll('♭','b').replaceAll('♯','#').replace(/\s/g,'')]);
const notationMarks=rows=>rows.map(note=>({at:[q(note.beat),q(note.duration),note.midi],beams:note.beams??[],slurs:note.slurs??[],openTieStart:note.openTieStart===true,repeatTieTo:note.repeatTieTo??null,playbackMuted:note.playbackMuted===true,omitOnFinalPass:note.omitOnFinalPass===true})).sort((a,b)=>a.at[0]-b.at[0]||a.at[2]-b.at[2]||a.at[1]-b.at[1]);
const report={kind:'guitarist-companion-a4-export-integrity',version:1,started:new Date().toISOString(),scope:'Export consistency only. This does not verify recognized music against the source PDF.',sources:[]};
for(const source of manifest.sources){
  const item={id:source.source.id,name:source.source.name,sourceSha256:source.source.sha256,parts:[]};report.sources.push(item);
  item.currentSourceSha256=createHash('sha256').update(await fs.readFile(source.source.path)).digest('hex');
  item.sourceUnchanged=item.currentSourceSha256===item.sourceSha256;
  for(const row of source.parts.filter(part=>part.status==='exported-candidate')){
    const result={partId:row.partId,partName:row.partName,status:'running',reviewRequired:row.reviewRequired};item.parts.push(result);
    try{
      assert.ok(item.sourceUnchanged,'Original PDF changed since import');
      const folder=path.join(directory,source.source.id),files=row.files;
      const buffers={};for(const [kind,file] of Object.entries(files)){buffers[kind]=await fs.readFile(path.join(folder,file));assert.equal(createHash('sha256').update(buffers[kind]).digest('hex'),row.hashes[kind],`${kind}: fingerprint changed`);}
      const project=parseProject(buffers.project),arranged=arrangeScore(project.score,project.partId,project.settings);
      const part=project.score.parts.find(part=>part.id===project.partId);
      result.writtenMeasures=(part.measures??project.score.measures).length;result.sourceNotes=part.notes.length;result.arrangedNotes=arranged.part.notes.length;
      assert.equal(result.arrangedNotes,result.sourceNotes,'Arrangement loses source notes');
      result.sourceVerified=Boolean(project.score.recognition?.sourceVerified);
      const xml=await parseMusicXml(buffers.musicxml.toString('utf8'));
      assert.deepEqual(harmonies(xml.parts[0].chords),harmonies(arranged.part.chords),'MusicXML chord names or onsets changed');
      result.xmlChordsMatch=true;
      assert.deepEqual(notes(xml.parts[0].notes),notes(arranged.part.notes),'MusicXML written notes changed');
      result.xmlWrittenNotesMatch=true;
      assert.deepEqual(notationMarks(xml.parts[0].notes),notationMarks(arranged.part.notes),'MusicXML source beams, phrasing or playback flags changed');
      result.xmlNotationMarksMatch=true;
      const xmlGrid=xml.parts[0].measures??xml.measures,arrangedGrid=arranged.part.measures??arranged.score.measures;
      for(const[index,bar]of arrangedGrid.entries())if(Object.hasOwn(bar,'endingText'))assert.equal(xmlGrid[index].endingText,bar.endingText,`MusicXML ending label changed at measure ${index+1}`);
      result.xmlEndingLabelsMatch=true;
      let expected;
      if(project.score.sourceFormReview?.performanceUnsupported===true){
        // Explicitly reviewed unsupported forms retain written music, without a
        // MIDI that would silently substitute an unverified performance order.
        assert.ok(!buffers.midi&&row.performanceUnsupported===true&&row.midiError,'Unsupported performance must be clearly documented without MIDI');
        result.performanceUnavailable=row.midiError;result.sourceFormNotes=project.score.sourceFormReview.unresolved??[];
      }else{
        expected=performedScoreTiming(arranged.score);
      }
      if(expected){
        const xmlPerformance=performedScoreTiming(xml);
        assert.deepEqual(notes(xmlPerformance.notes),notes(expected.notes),'MusicXML performed notes changed');
        assert.equal(q(xmlPerformance.beatLength),q(expected.beatLength),'MusicXML performance duration changed');
        result.xmlNotesMatch=true;result.performedMeasures=expected.bars.length;result.performedBeats=expected.beatLength;
      }
      if(buffers.midi){
        const midi=await parseMidi(buffers.midi),midiNotes=midi.parts.flatMap(part=>part.notes);
        assert.deepEqual(notes(midiNotes),notes(expected.notes),'MIDI sounding notes changed');
        result.midiNotesMatch=true;
      }else result.midiUnavailable=row.midiError??'No MIDI output';
      const task=getDocument({data:new Uint8Array(buffers.pdf),disableFontFace:true,useSystemFonts:false,stopAtErrors:true,verbosity:0});
      try{
        const document=await task.promise;result.pdfPages=document.numPages;
        assert.equal(document.numPages,row.render.result.pages,'PDF page count differs from preview');
        const actual=[];
        const expectedLabels=(part.measures??project.score.measures).map((bar,index)=>String(bar.label??index+1));
        const expectedLabelSet=new Set(expectedLabels);
        const targetHeight=11*(project.settings.textSize??100)/100*(project.settings.measureNumberSize??100)/100*.75;
        for(let page=1;page<=document.numPages;page++){
          const text=await (await document.getPage(page)).getTextContent();
          for(const entry of text.items)if(expectedLabelSet.has(entry.str??'')&&Math.abs(entry.height-targetHeight)<.08)actual.push(entry.str);
        }
        const remaining=[...actual];
        for(const label of expectedLabels){const index=remaining.indexOf(label);assert.ok(index>=0,`Missing PDF measure label ${label}`);remaining.splice(index,1);}
        result.pdfMeasureLabelsMatch=true;result.extraNumericLabels=remaining;
      }finally{await task.destroy();}
      result.unplayable=arranged.part.notes.filter(note=>note.unplayable).length;
      result.layoutFits=row.render.rowsFit;assert.ok(result.layoutFits,'A system extends into the footer');
      result.status=result.midiUnavailable||result.unplayable?'passed-with-warnings':'passed';
    }catch(error){result.status='failed';result.error=error.stack??String(error);}
  }
}
report.finished=new Date().toISOString();report.counts={sources:report.sources.length,parts:report.sources.flatMap(row=>row.parts).length};
for(const status of ['passed','passed-with-warnings','failed'])report.counts[status]=report.sources.flatMap(row=>row.parts).filter(row=>row.status===status).length;
await fs.writeFile(path.join(directory,'integrity-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report.counts));
if(report.counts.failed)process.exitCode=1;
