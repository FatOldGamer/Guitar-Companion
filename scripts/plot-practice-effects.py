"""Plot the actual PCM captured by the Oefenen audio acceptance test."""

import argparse
from array import array
from html import escape
import json
import math
from pathlib import Path
import sys
import wave


BASE = '#25628a'
EFFECT = '#a43b19'
GRID = '#dbe1e6'
TEXT = '#263745'
LEFT, RIGHT = 106, 960
WIDTH = 1000
FLOOR = -96
PITCH_EFFECTS = {'bend', 'vibrato', 'whammy'}


def read_wave(path):
    with wave.open(str(path), 'rb') as source:
        if source.getsampwidth() != 2:
            raise ValueError(f'{path.name} moet 16-bit PCM bevatten.')
        frames = array('h', source.readframes(source.getnframes()))
        if sys.byteorder == 'big':
            frames.byteswap()
        return frames, source.getnchannels(), source.getframerate()


def rms_db(samples):
    if not samples:
        return FLOOR
    power = sum(sample * sample for sample in samples) / len(samples)
    return max(FLOOR, 10 * math.log10(max(power / 32768**2, 1e-12)))


def envelope(frames, channels, rate, onset, duration):
    window = round(rate * .008)
    start = round(onset * rate)
    finish = min(round((onset + duration) * rate), len(frames) // channels)
    rows = []
    for first in range(start, finish, window):
        end = min(first + window, finish)
        center = ((first + end) / 2 - start) / rate
        rows.append((center, rms_db(frames[first * channels:end * channels])))
    return rows


def projected_pitch(frames, channels, rate, at, hz):
    # The known fixture note disambiguates subharmonics. Filtered averaging
    # before downsampling cuts the cost of the short autocorrelation windows.
    factor = max(1, rate // 12_000)
    width = factor * channels
    first = round((at - .018) * rate) * channels
    end = first + round(.036 * rate / factor) * width
    if first < 0 or end > len(frames):
        return None
    data = [sum(frames[i:i + width]) / width for i in range(first, end, width)]
    if rms_db(data) < -82:
        return None
    effective_rate = rate / factor
    lag_min = round(effective_rate / (hz * 1.25)) - 1
    lag_max = round(effective_rate / (hz * .80)) + 1
    if lag_min < 3 or lag_max * 2 >= len(data):
        return None
    length = len(data) - lag_max
    first_samples = data[:length]
    first_power = sum(sample * sample for sample in first_samples)
    scores = []
    for lag in range(lag_min, lag_max + 1):
        other = data[lag:lag + length]
        power = first_power * sum(sample * sample for sample in other)
        cross = sum(a * b for a, b in zip(first_samples, other))
        scores.append(cross / math.sqrt(power) if power else 0)
    index = max(range(1, len(scores) - 1), key=scores.__getitem__)
    left, peak, right = scores[index - 1:index + 2]
    if peak < .75 or peak < max(left, right):
        return None
    curvature = left - 2 * peak + right
    phase = .5 * (left - right) / curvature if curvature else 0
    return effective_rate / (lag_min + index + phase)


def pitch_curves(recordings, onset, beat, effect):
    if effect.get('id') not in PITCH_EFFECTS and 'pitchMidi' not in effect:
        return []
    hz = 440 * 2 ** ((effect.get('pitchMidi', 69) - 69) / 12)
    note_duration = effect.get('pitchBeats', 2.5) * beat
    result = []
    for point in range(2, math.ceil(note_duration / .02)):
        at = point * .02
        phase = at % beat
        if phase < .045 or phase > beat - .022:
            continue
        pitches = [projected_pitch(*recording, onset + at, hz) for recording in recordings]
        if all(pitches):
            result.append((at, 1200 * math.log2(pitches[1] / pitches[0])))
    return result


def label(x, y, value, size=13, anchor='start', weight=400, color=TEXT):
    return (f'<text x="{x:g}" y="{y:g}" fill="{color}" font-size="{size}" '
            f'text-anchor="{anchor}" font-weight="{weight}">{escape(str(value))}</text>')


def line(x1, y1, x2, y2, color=GRID, width=1, dashed=False):
    dash = ' stroke-dasharray="4 4"' if dashed else ''
    return (f'<line x1="{x1:g}" y1="{y1:g}" x2="{x2:g}" y2="{y2:g}" '
            f'stroke="{color}" stroke-width="{width}"{dash}/>')


def curve(rows, seconds, top, height, limits, color, dashed=False, points=False):
    lo, hi = limits
    coords = [(LEFT + at / seconds * (RIGHT - LEFT),
               top + height * (hi - max(lo, min(hi, value))) / (hi - lo)) for at, value in rows]
    if points:
        return ''.join(f'<circle cx="{x:.2f}" cy="{y:.2f}" r="2.2" fill="{color}"/>' for x, y in coords)
    path = ' '.join(f'{x:.2f},{y:.2f}' for x, y in coords)
    dash = ' stroke-dasharray="5 3"' if dashed else ''
    return f'<polyline fill="none" stroke="{color}" stroke-width="1.65"{dash} points="{path}"/>'


def chart_grid(top, height, ticks, limits, unit):
    lo, hi = limits
    result = [f'<rect x="{LEFT}" y="{top:g}" width="{RIGHT-LEFT}" height="{height:g}" fill="#fafcfe"/>']
    for quarter in range(5):
        x = LEFT + quarter / 4 * (RIGHT - LEFT)
        result.append(line(x, top, x, top + height, dashed=quarter not in (0, 4)))
    for tick in ticks:
        y = top + height * (hi - tick) / (hi - lo)
        result.extend([line(LEFT, y, RIGHT, y), label(LEFT - 10, y + 4, f'{tick:g}', anchor='end', size=11)])
    result.append(label(22, top + 15, unit, size=12))
    return result


def render(audio, recordings, offset):
    beat = 60 / audio['bpm']
    seconds = beat * 4
    panels = []
    top = 132
    for index, effect in enumerate(audio['effects']):
        onset = offset + index * seconds
        curves = [envelope(*recording, onset, seconds) for recording in recordings]
        pitch = pitch_curves(recordings, onset, beat, effect)
        panels.append(label(LEFT, top, f'{index + 1}. {effect["label"]}', size=17, weight=650))
        top += 13
        panels.extend(chart_grid(top, 84, [-96, -80, -60, -40, -20], (FLOOR, -20), 'dBFS'))
        panels.append(curve(curves[0], seconds, top, 84, (FLOOR, -20), BASE, dashed=True))
        panels.append(curve(curves[1], seconds, top, 84, (FLOOR, -20), EFFECT))
        top += 84
        if pitch:
            top += 16
            ceiling = max(50, 50 * math.ceil(max(abs(value) for _, value in pitch) / 50))
            limits = (-ceiling, ceiling)
            panels.extend(chart_grid(top, 53, [-ceiling, 0, ceiling], limits, 'cent'))
            panels.append(curve(pitch, seconds, top, 53, limits, EFFECT, points=True))
            top += 53
        for quarter in range(5):
            x = LEFT + quarter / 4 * (RIGHT - LEFT)
            time = f'{quarter * beat:.3f}'.rstrip('0').rstrip('.').replace('.', ',')
            panels.append(label(x, top + 16, f'{time} s', anchor='middle', size=11))
        top += 45

    height = top + 14
    content = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {WIDTH} {height}" '
               f'width="{WIDTH}" height="{height}" role="img" aria-labelledby="title desc" '
               'font-family="Segoe UI, sans-serif">',
               '<title id="title">Guitarist Companion · Klankeffecten in Oefenen</title>',
               '<desc id="desc">A/B-vergelijking per maat van opgenomen PCM; toonhoogteverschillen als punten.</desc>',
               '<rect width="100%" height="100%" fill="#fff"/>',
               label(22, 36, 'Klankeffecten in Oefenen', size=25, weight=700),
               label(22, 60, f'{audio["bpm"]} BPM · {audio["sampleRate"]:,} Hz · RMS per 8 ms · streep per tel'.replace(',', ' ')),
               line(22, 84, 55, 84, BASE, width=2, dashed=True), label(64, 89, 'Zonder effect'),
               line(195, 84, 228, 84, EFFECT, width=2), label(237, 89, 'Met effect'),
               '<circle cx="367" cy="84" r="3" fill="' + EFFECT + '"/>',
               label(379, 89, 'Toonhoogteverschil tussen de opnames, waar meetbaar'),
               label(22, 109, 'De korte pieken op de tellen komen van de metronoom.', size=12),
               *panels, '</svg>']
    return '\n'.join(content) + '\n'


def main():
    parser = argparse.ArgumentParser(description='Maak een A/B-visualisatie van de opgenomen oefeneffecten.')
    parser.add_argument('report', type=Path, help='JSON-rapport naast de twee 16-bit PCM-opnamen')
    parser.add_argument('output', type=Path, help='Pad van de SVG-uitvoer')
    parser.add_argument('--legacy-offset', type=float, default=.03,
                        help='Seconden vóór de eerste tel in een rapport zonder recordingOffsetSeconds')
    args = parser.parse_args()
    audio = json.loads(args.report.read_text(encoding='utf-8-sig'))['audio']
    recordings = [read_wave(args.report.parent / file) for file in audio['files']]
    if len(recordings) != 2 or any(rate != audio['sampleRate'] for _, _, rate in recordings):
        raise ValueError('Verwacht twee opnamen met de samplesnelheid uit het rapport.')
    offset = audio.get('recordingOffsetSeconds', args.legacy_offset)
    if not math.isfinite(offset) or offset < 0:
        raise ValueError('De opname-offset moet positief of nul zijn.')
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(render(audio, recordings, offset), encoding='utf-8')


if __name__ == '__main__':
    main()
