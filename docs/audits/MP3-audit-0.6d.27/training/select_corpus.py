"""Select a reproducible small subset of Google LLC's CC BY 4.0 Groove MIDI Dataset."""

import csv
import hashlib
import io
import json
import random
from collections import defaultdict
from pathlib import Path
from urllib.request import Request, urlopen
from zipfile import ZipFile

URL = 'https://storage.googleapis.com/magentadata/datasets/groove/groove-v1.0.0.zip'
LENGTH = 5111599714
ETAG = '"99db7e2a087761a913b2abfb19e86181"'
LICENSE = 'https://creativecommons.org/licenses/by/4.0/'
FOLDER = Path(__file__).parent


class RemoteArchive(io.RawIOBase):
    def __init__(self):
        self.position = 0
        self.offset = 0
        self.buffer = b''
        self.downloaded = 0

    def seekable(self):
        return True

    def tell(self):
        return self.position

    def seek(self, offset, whence=0):
        self.position = (0, self.position, LENGTH)[whence] + offset
        if self.position < 0:
            raise OSError('Invalid ZIP seek')
        return self.position

    def read(self, size=-1):
        start = min(LENGTH, self.position)
        end = LENGTH if size < 0 else min(LENGTH, start + size)
        if end <= start:
            return b''
        if not (self.offset <= start and end <= self.offset + len(self.buffer)):
            limit = min(LENGTH, max(end, start + 65536))
            if limit - start > 8_000_000 or self.downloaded + limit - start > 110_000_000:
                raise OSError('Selected dataset ranges exceed the experiment budget')
            headers = {'Range': f'bytes={start}-{limit - 1}', 'If-Match': ETAG}
            with urlopen(Request(f'{URL}?gc_range={start}-{limit - 1}', headers=headers), timeout=40) as response:
                if response.status != 206 or response.headers.get('Content-Range') != f'bytes {start}-{limit - 1}/{LENGTH}':
                    raise OSError('The dataset server returned a different byte range')
                self.offset, self.buffer = start, response.read(limit - start + 1)
            if len(self.buffer) != limit - start:
                raise OSError('Incomplete ZIP range')
            self.downloaded += len(self.buffer)
        self.position = end
        return self.buffer[start - self.offset : end - self.offset]


def choose(rows):
    grouped = defaultdict(list)
    for row in rows:
        if row['audio_filename'] and row['beat_type'] == 'beat' and 3.5 <= float(row['duration']) <= 28:
            grouped[row['drummer']].append(row)
    candidates = sorted(drummer for drummer, clips in grouped.items() if len(clips) >= 3)
    if len(candidates) < 4:
        raise ValueError(f'Too few players in official metadata: {candidates}')
    test_players = {candidates[1], candidates[-1]}
    rng = random.Random(20261205)
    for drummer in candidates:
        rows = sorted(grouped[drummer], key=lambda row: (float(row['duration']), row['id']))[:8]
        split = 'test' if drummer in test_players else 'train'
        for row in rng.sample(rows, 3):
            yield row, split


def main():
    source = RemoteArchive()
    clips = []
    with ZipFile(source) as archive:
        info = next(name for name in archive.namelist() if name.endswith('/info.csv') and not name.startswith('__MACOSX'))
        prefix = info.removesuffix('info.csv')
        rows = list(csv.DictReader(archive.read(info).decode('utf-8-sig').splitlines()))
        selections = list(choose(rows))
        for row, split in selections:
            clip = {'drummer': row['drummer'], 'split': split, 'style': row['style'], 'id': row['id']}
            for kind, extension in [('audio', 'wav'), ('midi', 'mid')]:
                member = prefix + row[f'{kind}_filename']
                data = archive.read(member)
                name = f'{len(clips):02d}.{extension}'
                (FOLDER / name).write_bytes(data)
                clip[kind] = {'member': member, 'local': name, 'sha256': hashlib.sha256(data).hexdigest()}
            clips.append(clip)
            print(len(clips), split, row['drummer'], round(float(row['duration']), 2), flush=True)
    manifest = {'source': URL, 'provider': 'Google LLC, Groove MIDI Dataset', 'license': LICENSE,
                'objectETag': ETAG, 'downloadedRangeBytes': source.downloaded, 'clips': clips}
    (FOLDER / 'corpus.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
