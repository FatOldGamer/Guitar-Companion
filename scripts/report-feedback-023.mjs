import {readFile,writeFile,mkdir,copyFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import path from 'node:path';

const root=path.resolve(import.meta.dirname,'..');
const [uiArgument,broadArgument,portableArgument]=process.argv.slice(2);
if(!uiArgument||!broadArgument||!portableArgument)throw Error('Geef de twee gecontroleerde bewijsmapjes en de portable bouwmap op.');
const resolve=value=>path.resolve(root,value);
const json=async file=>JSON.parse((await readFile(file,'utf8')).replace(/^\uFEFF/,''));
const uiRoot=resolve(uiArgument),broadRoot=resolve(broadArgument),portableRoot=resolve(portableArgument);
const ui=await json(path.join(uiRoot,'feedback-023-report.json'));
const broad=await json(path.join(broadRoot,'complete-controls-report.json'));
if(ui.status!=='passed'||broad.status!=='passed'||!ui.packaged||!broad.packaged||ui.version!=='0.2.3'||broad.version!=='0.2.3'||broad.summary?.failed||broad.summary?.skipped)throw Error('Er staat nog een rode eindcontrole open.');
const sfx=await json(resolve('test-results/feedback-023-sfx-final/feedback-023-report.json')),sfxExit=await json(resolve('.local/sfx-023-exit.json'));
if(sfx.status!=='passed'||sfx.version!=='0.2.3'||!sfx.packaged||sfxExit.exitCode!==0)throw Error('De losse portable EXE is niet met succes getest.');
const tap=await readFile(resolve('.local/unit-023-final.tap'),'utf8');
const unit={tests:Number(/ℹ tests (\d+)/.exec(tap)?.[1]),pass:Number(/ℹ pass (\d+)/.exec(tap)?.[1]),fail:Number(/ℹ fail (\d+)/.exec(tap)?.[1])};
if(!unit.tests||unit.tests!==unit.pass||unit.fail!==0)throw Error('De codecontroles zijn niet allemaal geslaagd.');
const hash=async file=>{const digest=createHash('sha256');for await(const chunk of createReadStream(file))digest.update(chunk);return digest.digest('hex');};
const files=['Guitarist-Companion-0.2.3-Portable.exe','win-unpacked/Guitarist Companion.exe','win-unpacked/resources/app.asar'];
const artifacts=await Promise.all(files.map(async file=>({file,bytes:(await stat(path.join(portableRoot,file))).size,sha256:await hash(path.join(portableRoot,file))})));
const dependency=await json(resolve('.local/dependency-audit-023.json'));
const output=resolve('output/feedback-0.2.3');await mkdir(output,{recursive:true});
for(const file of ['feedback-023-report.json','process-exit.json'])await copyFile(path.join(uiRoot,file),path.join(output,file));
await copyFile(path.join(broadRoot,'complete-controls-report.json'),path.join(output,'complete-controls-report.json'));
await copyFile(path.join(broadRoot,'launcher-result.json'),path.join(output,'portable-process-exit.json'));
await copyFile(resolve('.local/portable-023-content-proof.json'),path.join(output,'portable-content-proof.json'));
await copyFile(resolve('.local/distribution-023-proof.json'),path.join(output,'distribution-proof.json'));
const images=['01-rustig-begin.png','02-synchrone-versleepbare-kaarten.png','03-getimede-akkoordkaarten.png','04-werkelijke-shellgrepen.png','05a-maat-2-tijdens-ronde-2.png'];
for(const file of images)await copyFile(path.join(uiRoot,file),path.join(output,file));
const changes=[
  'Rustig startscherm met drie keuzes; een vaste werkruimte met korte gereedschapstabs en herkenbare pictogrammen.',
  'Maatkaarten en akkoordkaarten verslepen. Elk akkoord krijgt een instelbare, exacte nootduur.',
  'Kaarten en tekst vormen één schema. Ongeldige invoer kan nooit een verborgen oud schema openen.',
  'Een eigen schema opslaan bewaart dat schema. Verlaten beschermt onbewaarde invoer; openen in de werkruimte vraagt niet opnieuw om dezelfde bouwdraft te bewaren.',
  'De selectie blijft behouden bij algemene voorkeuren en tabwissels. Lokale omkeringen wijzigen de overige akkoorden niet.',
  'Open grepen zijn vollediger. Shells en halsvoorkeuren leveren samenhangende, speelbare posities op. De diagrammen tonen de werkelijke TAB; een identieke uitkomst wordt als zodanig gemeld.',
  'Instellingen blijven open na toepassen. Verborgen previews worden pas gegraveerd bij openen en schalen mee met het venster.',
];
const report={version:'0.2.3',created:new Date().toISOString(),changes,unit,ui:{path:uiArgument,packaged:ui.packaged,cases:ui.cases},broad:{path:broadArgument,packaged:broad.packaged,summary:broad.summary,cases:broad.cases},sfx:{status:sfx.status,version:sfx.version,cases:sfx.cases,exit:sfxExit.exitCode},dependencyVulnerabilities:dependency.metadata.vulnerabilities,artifacts,epipeGuardSha256:await hash(resolve('desktop/log-stream-errors.cjs')),limits:[
  'Geautomatiseerde schermtests in aparte profielen, plus visuele controle van screenshots. De nieuwe interface is nog niet door de gebruiker beoordeeld.',
  'De herhaalroute gebruikt echte afspeelcallbacks, maar is geen proef met een fysieke gitaar of microfoon.',
  'Deze wijziging breidt de zoekcatalogi of algemene PDF-herkenning niet uit. De brede test controleert eigen bronbestanden en bronroutes; dit bewijst geen foutloze herkenning van iedere willekeurige PDF.',
  'De brede regressie controleert betekenisvolle routes en instellingen; niet iedere combinatie van alle mogelijke waarden is afzonderlijk getest.',
]};
await writeFile(path.join(output,'audit.json'),JSON.stringify(report,null,2)+'\n');
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const passed=cases=>cases.filter(row=>row.status==='passed').length;
await writeFile(path.join(output,'audit.html'),`<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Guitarist Companion 0.2.3 — controle</title><style>body{font:16px/1.65 system-ui;color:#293c50;background:#f2f5f8;max-width:1100px;margin:40px auto;padding:0 24px}h1{letter-spacing:-.04em;font-size:38px}h2{margin-top:36px}section{background:white;border:1px solid #dce3eb;border-radius:12px;padding:26px;margin:22px 0}img{display:block;width:100%;border:1px solid #dce3eb;border-radius:8px}li{margin:8px 0}a{color:#2b609b}small{color:#6c7b8b}code{font-size:11px;overflow-wrap:anywhere}.checks{display:flex;gap:25px;flex-wrap:wrap}.checks b{font-size:27px;display:block}summary{cursor:pointer}</style><h1>Guitarist Companion 0.2.3</h1><p>De feedback over tekstdrukte, maatkaarten en greepkeuzes is verwerkt.</p><section class="checks"><div><b>${unit.pass}/${unit.tests}</b>codecontroles</div><div><b>${passed(ui.cases)}/${ui.cases.length}</b>gerichte schermscenario’s${ui.packaged?' in portable':''}</div><div><b>${broad.summary.passed}/${broad.summary.scenarios}</b>brede scenario’s</div></section><section><h2>Wat is veranderd?</h2><ul>${changes.map(c=>`<li>${escape(c)}</li>`).join('')}</ul></section>${images.map((file,i)=>`<section><h2>${['Beginnen','Akkoorden maken','Exacte nootduren','Werkelijke shellgrepen','Eén maat herhalen'][i]}</h2><img src="${file}" alt="${escape(file)}"></section>`).join('')}<section><h2>Wat is gecontroleerd?</h2><details><summary>De gerichte schermscenario’s</summary><ul>${ui.cases.map(c=>`<li>${escape(c.name)} · ${escape(c.status)}</li>`).join('')}</ul></details><details><summary>De brede regressie</summary><ul>${broad.cases.map(c=>`<li>${escape(c.name)} · ${escape(c.status)}</li>`).join('')}</ul></details><p>De afhankelijkhedencontrole meldde ${dependency.metadata.vulnerabilities.total} bekende kwetsbaarheden. De bescherming tegen de eerdere EPIPE-fout is behouden en opnieuw getest.</p><h2>Grenzen van de controle</h2><ul>${report.limits.map(c=>`<li>${escape(c)}</li>`).join('')}</ul><details><summary>Bestandsbewijzen</summary>${artifacts.map(a=>`<p>${escape(a.file)}<br><code>${a.sha256}</code></p>`).join('')}</details><p><a href="audit.json">Volledig bewijsbestand</a> · <a href="feedback-023-report.json">Gerichte test</a> · <a href="complete-controls-report.json">Brede test</a></p></section><small>Opgebouwd uit de vastgelegde eindresultaten. ${escape(report.created)}</small></html>`);
console.log(output);
