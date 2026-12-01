import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';

const root=path.resolve(import.meta.dirname,'..');
const option=(name,fallback)=>process.argv.find(value=>value.startsWith(`--${name}=`))?.slice(name.length+3)??fallback;
const batch=path.join(root,'test-results/a4-batch');
const output=path.resolve(option('output',path.join(batch,'published')));
const reviewPath=path.resolve(option('reviews',path.join(batch,'reviews.json')));
const inventory=JSON.parse(await fs.readFile(path.join(batch,'inventory/manifest.json'),'utf8'));
const reviews=JSON.parse(await fs.readFile(reviewPath,'utf8'));
const auditFiles=[['final-audit.json','Verwerkingsaudit.json'],['navigation-core-audit.json','Softwarecontrole.json'],['curves-review-016.json','Bogencontrole.json'],['form-review-coverage-016.json','Vormcontrole.json'],['ending-label-overlay-audit.json','Eindebeugelcontrole.json'],['chord-symbol-review.json','Akkoordcontrole.json'],['source-enriched/final-enrichment-audit.json','Bronbalkjescontrole.json'],['../instruments-016/audio-audit.json','Klankencontrole.json'],['../instruments-016/packaged-assets-verification.json','Portable-klankencontrole.json']];
for(const [from]of auditFiles)await fs.access(path.join(batch,from));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safe=value=>String(value).replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').replace(/[. ]+$/,'').slice(0,140);
const kinds={project:['Projecten','.guitarist'],pdf:['Bladmuziek','.pdf'],musicxml:['MusicXML','.musicxml'],midi:['MIDI','.mid']};
for(const name of ['Bronnen','Projecten','Bladmuziek','MusicXML','MIDI','Controle'])await fs.mkdir(path.join(output,name),{recursive:true});
let prior={files:{}};
try{prior=JSON.parse(await fs.readFile(path.join(output,'Controle/publicatie.json'),'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
const publication={kind:'guitarist-companion-a4-publication',updated:new Date().toISOString(),files:{...prior.files},sources:[]};

async function publish(from,relative){
  const bytes=await fs.readFile(from),digest=hash(bytes);
  let target=path.join(output,relative);
  try{
    const existing=hash(await fs.readFile(target));
    if(existing===digest){publication.files[relative]=digest;return relative;}
    if(prior.files[relative]!==existing){
      const parsed=path.parse(relative);
      relative=path.join(parsed.dir,`${parsed.name} - gecontroleerde versie${parsed.ext}`);
      target=path.join(output,relative);
      try{const changed=hash(await fs.readFile(target));if(changed!==digest&&prior.files[relative]!==changed)throw Error(`Een eigen gewijzigd resultaat blijft behouden: ${target}`);}catch(error){if(error.code!=='ENOENT')throw error;}
    }
  }catch(error){if(error.code!=='ENOENT')throw error;}
  const pending=path.join(path.dirname(target),`.${randomUUID()}.pending`);
  await fs.writeFile(pending,bytes,{flag:'wx'});
  await fs.rename(pending,target);
  publication.files[relative]=digest;
  return relative;
}

for(const source of inventory.files){
  const review=reviews[source.sha256];
  const row={name:source.name,sha256:source.sha256,pages:source.pageCount,status:'in-verwerking',notes:'Inlezen en inhoudelijke controle zijn bezig.',parts:[],source:path.join('Bronnen',source.name)};
  row.source=await publish(source.source,row.source);
  if(review){
    row.status=review.status;row.notes=review.summary;row.checks=review.checks;row.corrections=review.corrections??[];row.remaining=review.remaining??[];row.information=review.information??[];row.previousRemarks=review.previousRemarks??[];row.resolution=review.resolution;
    if(review.exportDirectory){
      const report=JSON.parse(await fs.readFile(path.join(review.exportDirectory,'export-report.json'),'utf8'));
      if(report.source.sha256!==source.sha256)throw Error(`Bronvingerafdruk wijkt af bij ${source.name}`);
      const accepted=report.parts.filter(part=>part.status==='exported-candidate'&&(!review.partIds||review.partIds.includes(part.partId)));
      if(!accepted.length)throw Error(`Geen resultaat voor ${source.name}`);
      for(const [index,part]of accepted.entries()){
        const basename=safe(path.basename(source.name,'.pdf')+(accepted.length>1?` - ${index+1} ${part.partName}`:''));
        const item={name:part.partName,writtenNotes:part.sourceNotes,chords:part.sourceChords,files:{},warnings:part.warnings??[]};
        for(const[kind,file]of Object.entries(part.files)){
          if(!kinds[kind])continue;
          const [folder,extension]=kinds[kind];
          item.files[kind]=await publish(path.join(review.exportDirectory,file),path.join(folder,basename+extension));
        }
        row.parts.push(item);
      }
    }
  }
  publication.sources.push(row);
  await fs.writeFile(path.join(output,'Controle',source.name.replace(/\.pdf$/i,'.json')),JSON.stringify(row,null,2));
}
await fs.writeFile(path.join(output,'Controle/publicatie.json'),JSON.stringify(publication,null,2));
const csvCell=value=>`"${String(value??'').replaceAll('"','""')}"`;
const statusLabels={'in-verwerking':'In verwerking','gecontroleerd':'Gecontroleerd','gecontroleerd-met-opmerkingen':'Gecontroleerd met opmerkingen','controle-nodig':'Nadere controle nodig'};
const csv=[['Bestand','Bronpaginas','Status','Gitaarpartijen','Toelichting','Openstaande punten','Bronkeuzes en oefeninstellingen'],...publication.sources.map(row=>[row.name,row.pages,statusLabels[row.status]??row.status,row.parts.length,row.notes,(row.remaining??[]).join(' | '),(row.information??[]).join(' | ')])].map(line=>line.map(csvCell).join(';')).join('\r\n');
await fs.writeFile(path.join(output,'Controle.csv'),'\ufeff'+csv);
const href=value=>value.split(path.sep).map(encodeURIComponent).join('/');
const links=files=>Object.entries(files).map(([kind,file])=>`<a href="${href(file)}">${{project:'Project',pdf:'PDF',musicxml:'MusicXML',midi:'MIDI'}[kind]}</a>`).join(' · ');
const totals=publication.sources.reduce((sum,row)=>(sum[row.status]=(sum[row.status]??0)+1,sum),{});
const html=`<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Guitar Companion - A4 repertoire</title><style>
body{font:16px/1.5 system-ui,sans-serif;background:#f6f5f0;color:#202623;margin:0}main{max-width:1400px;margin:auto;padding:32px}h1{margin:0}p{max-width:1000px}input,select{padding:10px;font:inherit;border:1px solid #bfc7be;border-radius:6px;margin:4px 12px 16px 0}input{min-width:280px}table{width:100%;border-collapse:collapse;background:white}th,td{padding:12px;text-align:left;border-bottom:1px solid #d9dfd8;vertical-align:top}th{background:#e6ede5}a{color:#176252}small{display:block;color:#53615a}.badge{border-radius:5px;padding:3px 6px;white-space:nowrap;background:#ecebe4}.gecontroleerd{background:#d7eddb}.gecontroleerd-met-opmerkingen{background:#fff0c9}.controle-nodig{background:#f9d9d4}details{margin-top:6px}summary{cursor:pointer}footer{margin-top:24px;color:#53615a}@media(max-width:800px){main{padding:12px}table{font-size:14px}th,td{padding:6px}}</style><main><h1>Guitar Companion</h1><p>Het A4-repertoire: ${inventory.fileCount} bronbestanden en ${inventory.pageCount} bronpagina's. Bij elk nummer staan de bewerkbare gitaarpartij en de uitvoer. De bronkopieën zijn ongewijzigd. Omzetting en inhoudelijke controle hebben afzonderlijke resultaten.</p><p>${Object.entries(totals).map(([status,count])=>`${escape(statusLabels[status]??status)}: <b>${count}</b>`).join(' · ')}</p><input id="search" type="search" placeholder="Zoek een nummer" aria-label="Zoek een nummer"><select id="status" aria-label="Filter op status"><option value="">Alle statussen</option>${Object.entries(statusLabels).map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select><table><thead><tr><th>Nummer</th><th>Controle</th><th>Gitaarpartij</th></tr></thead><tbody>${publication.sources.map(row=>`<tr data-status="${row.status}"><td><b>${escape(row.name.replace(/\.pdf$/i,''))}</b><small>${row.pages} bronpagina${row.pages===1?'':"'s"} · <a href="${href(row.source)}">Origineel</a></small></td><td><span class="badge ${row.status}">${escape(statusLabels[row.status]??row.status)}</span><small>${escape(row.notes)}</small>${row.information?.length?`<details><summary>Bronkeuzes en oefeninstellingen</summary><ul>${row.information.map(note=>`<li>${escape(note)}</li>`).join('')}</ul></details>`:''}${row.remaining?.length?`<details><summary>Bronopmerkingen</summary><ul>${row.remaining.map(note=>`<li>${escape(note)}</li>`).join('')}</ul></details>`:''}<small><a href="${href(path.join('Controle',row.name.replace(/\.pdf$/i,'.json')))}">Controlegegevens</a></small></td><td>${row.parts.map(part=>`<div>${row.parts.length>1?escape(part.name)+'<br>':''}${links(part.files)}<small>${part.writtenNotes} geschreven noten · ${part.chords} akkoordtekens</small></div>`).join('')}</td></tr>`).join('')}</tbody></table><footer>Bijgewerkt: ${escape(new Date(publication.updated).toLocaleString('nl-NL',{timeZone:'Europe/Amsterdam'}))}. <a href="Controle.csv">Overzicht voor Excel</a></footer></main><script>function filter(){const q=document.querySelector('#search').value.toLocaleLowerCase('nl');const state=document.querySelector('#status').value;for(const row of document.querySelectorAll('tbody tr'))row.hidden=!row.textContent.toLocaleLowerCase('nl').includes(q)||(state&&row.dataset.status!==state);}document.querySelector('#search').addEventListener('input',filter);document.querySelector('#status').addEventListener('change',filter);</script></html>`;
await fs.writeFile(path.join(output,'Overzicht.html'),html);
await fs.writeFile(path.join(output,'Verwerking.txt'),`A4-verwerking bijgewerkt: ${publication.updated}\n${JSON.stringify(totals,null,2)}\nOpen Overzicht.html voor de resultaten per nummer. Bronnen bevat ongewijzigde kopieën.\n`);
const available=publication.sources.flatMap(row=>row.parts).reduce((sum,part)=>{
  for(const kind of Object.keys(part.files))sum[kind]=(sum[kind]??0)+1;
  return sum;
},{});
await fs.writeFile(path.join(output,'Lees mij.txt'),`Guitar Companion - A4 repertoire

${inventory.fileCount} bronbestanden, ${inventory.pageCount} oorspronkelijke pagina's.
${available.pdf??0} nieuwe PDF's, ${available.project??0} bewerkbare projecten en ${available.midi??0} MIDI-bestanden.

Open Overzicht.html om een nummer, de oorspronkelijke PDF, het project en de uitvoer te openen.
Open de .guitarist-projecten in Guitarist Companion 0.1.16 Portable.
De bronkopieën zijn ongewijzigd. Eerdere eigen wijzigingen worden behouden.

Controle-uitkomsten:
${Object.entries(totals).map(([status,count])=>`${statusLabels[status]??status}: ${count}`).join('\r\n')}

De eerdere opmerkingen zijn opnieuw onderzocht: harmonieposities, vormtekens, eindebeugels, frasering en bronbalkjes zijn gecontroleerd en waar nodig hersteld. Iedere uitvoer is teruggelezen en de PDF-pagina's zijn visueel gecontroleerd.
Bronkeuzes en oefeninstellingen staan per nummer afzonderlijk vermeld. Een niet-gedrukt tempo blijft een aanpasbaar oefentempo. Several times en vergelijkbare aanwijzingen bepalen geen vast concertaantal; het gekozen aantal oefenrondes blijft herkenbaar. Akkoordposities die een muzikale lezing vragen, staan met hun afleiding in de controlegegevens.

Bijzondere uitvoer:
- Dans les rues d'Antibes: complete Intro/AA/B/AA/Interlude/CC/CC swingend/Coda-route, 159 maatbezoeken en 636 tellen, ook als MIDI. Swingend blijft de gedrukte stijlaanwijzing; er is geen numerieke swingverhouding verzonnen.
- That's a Plenty: D44-55 zijn zichtbare bronreferentie. Volgens de gedrukte aanwijzing spelen bas en gitaar daar niet; de gitaar-MIDI en oefenroute blijven daar stil.
- If I could be with you: bronnotatie zonder TAB in standaardstemming; extra DADGAD-variant met dezelfde 157 bronnoten en speelbare TAB. Stem daarvoor D-A-D-G-A-D.
- Achtsten en zestienden behouden de balkjes uit de bron. Letterlijke eindebeugellabels, lege beugels en bronbogen blijven behouden.

Controle.csv bevat het overzicht. Controle bevat toegepaste correcties, eerdere opmerkingen, bronkeuzes en exportbewijzen.
`);
for(const [from,to]of auditFiles){
  await publish(path.join(batch,from),path.join('Controle',to));
}
// Include the audit files in the same publication fingerprint record.
await fs.writeFile(path.join(output,'Controle/publicatie.json'),JSON.stringify(publication,null,2));
console.log(JSON.stringify({output,sourceFiles:inventory.fileCount,statusCounts:totals,publishedParts:publication.sources.flatMap(row=>row.parts).length},null,2));
