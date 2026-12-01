import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
for(const file of ['baby-brown.json','big-butter-and-egg-man.json']){
  const target=path.join(root,'src/transcriptions',file),reference=JSON.parse(await fs.readFile(target,'utf8'));
  const model=JSON.parse(await fs.readFile(path.join(root,'test-results/a4-batch/source-enriched',reference.sha256.slice(0,12),'score.json'),'utf8'));
  const notes=model.parts[0].notes;let start=0,index=0;
  for(const bar of reference.measures){
    for(const event of bar.events){
      if(event.midi===null)continue;
      const note=notes[index++];
      if(!note||Math.abs(note.beat-(start+event.offset))>1e-6||Math.abs(note.duration-event.duration)>1e-6||note.midi!==event.midi)throw Error(`${file}: the source reference differs at note ${index}`);
      if(note.beams!==undefined)event.beams=note.beams;
    }
    start+=bar.length;
  }
  if(index!==notes.length)throw Error(`${file}: source note count`);
  await fs.writeFile(target,JSON.stringify(reference,null,2)+'\n');
  console.log(`${file}: ${index} source notes, original pitch and timing unchanged.`);
}
