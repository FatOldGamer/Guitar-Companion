"""Reproduce the pinned renderer without any dependency on a Codex installation.

Requirements: Python3.14+ (stdlib compression.zstd), internet, write access to this
repository. Run from any directory: python scripts/prepare-poppler.py
The shipped Windows application does not need Python or an installed Poppler.
"""
from pathlib import Path
from compression import zstd
import hashlib,io,json,os,tarfile,urllib.request,urllib.parse,uuid,zipfile

ROOT=Path(__file__).resolve().parents[1]
LOCK=json.loads((ROOT/'scripts/poppler-runtime-lock.json').read_text(encoding='utf8'))
OUTPUT=ROOT/'.local/poppler';CACHE=ROOT/'.local/poppler-cache'
EXPECTED={row['path']:row for row in LOCK['files']}
if len(EXPECTED)!=len(LOCK['files'])or not OUTPUT.resolve().is_relative_to(ROOT.resolve())or not CACHE.resolve().is_relative_to(ROOT.resolve()):raise ValueError('Invalid lock or managed workspace path.')
DONE=set()
def sha(data):return hashlib.sha256(data).hexdigest()
def download(url,expected):
 if not url.startswith('https://'):raise ValueError('Only HTTPS downloads are accepted.')
 CACHE.mkdir(parents=True,exist_ok=True)
 filename=CACHE/(expected+'-'+Path(urllib.parse.urlparse(url).path).name)
 if filename.exists():data=filename.read_bytes()
 else:
  with urllib.request.urlopen(url,timeout=45)as response:data=response.read(40*1024*1024+1)
  if len(data)>40*1024*1024:raise ValueError('A pinned source package exceeds the preparation limit.')
  if sha(data)!=expected:raise ValueError('Download hash differs: '+url)
  filename.write_bytes(data)
 if sha(data)!=expected:raise ValueError('Cached download hash differs: '+url)
 return data
def write(relative,data):
 if relative not in EXPECTED:return
 target=(OUTPUT/relative).resolve()
 if not target.is_relative_to(OUTPUT.resolve()):raise ValueError('Unsafe runtime filename.')
 if relative in DONE:raise ValueError('Duplicate runtime entry: '+relative)
 if sha(data)!=EXPECTED[relative]['sha256']:raise ValueError('Runtime payload hash differs: '+relative)
 if target.is_file()and sha(target.read_bytes())==EXPECTED[relative]['sha256']:DONE.add(relative);return
 target.parent.mkdir(parents=True,exist_ok=True)
 pending=target.with_name('.'+uuid.uuid4().hex+'.pending')
 try:
  with pending.open('xb')as output:output.write(data)
  os.replace(pending,target)
 finally:
  if pending.exists():pending.unlink()
 DONE.add(relative)

if LOCK.get('licenseComplete')is not True:raise ValueError('The reviewed runtime lock lacks complete notices.')
for package in LOCK['packages']:
 raw=download(package['url'],package['sha256'])
 with zipfile.ZipFile(io.BytesIO(raw))as container:
  for name in container.namelist():
   if not name.endswith('.tar.zst'):continue
   with tarfile.open(fileobj=io.BytesIO(zstd.decompress(container.read(name))),mode='r:')as archive:
    for member in archive:
     if not member.isfile():continue
     name=member.name.replace('\\','/')
     relative='notices/'+package['name']+'/'+name.removeprefix('info/')if name.startswith('info/')else name
     if relative in EXPECTED:write(relative,archive.extractfile(member).read())
 supplement=package.get('licenseSupplement')
 if supplement:
  raw=download(supplement['sourceUrl'],supplement['sourceSha256'])
  with tarfile.open(fileobj=io.BytesIO(raw),mode='r:*')as archive:
   for member in archive:
    relative='notices/'+package['name']+'/licenses/'+Path(member.name).name
    if member.isfile()and relative in EXPECTED:write(relative,archive.extractfile(member).read())
 print(package['name'],package['version'],package['build'],flush=True)
missing=set(EXPECTED)-DONE
if missing:raise ValueError('Pinned runtime files are missing: '+', '.join(sorted(missing)))
extras={p.relative_to(OUTPUT).as_posix()for p in OUTPUT.rglob('*')if p.is_file()}-set(EXPECTED)-{'manifest.json'}
if extras:raise ValueError('Unexpected files in the managed runtime; review them before building: '+', '.join(sorted(extras)))
(OUTPUT/'manifest.json').write_bytes((ROOT/'scripts/poppler-runtime-lock.json').read_bytes())
print('Ready:',OUTPUT,LOCK['version'],len(DONE),'verified files; every DLL has exact provenance and notices.')
