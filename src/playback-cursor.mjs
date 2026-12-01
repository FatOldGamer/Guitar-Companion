export function playbackAnchorX(anchors, beat) {
  const next = anchors.findIndex(([at]) => at >= beat);
  if (next === 0) return anchors[0][1];
  if (next === -1) return anchors.at(-1)[1];
  const [leftBeat, leftX] = anchors[next - 1];
  const [rightBeat, rightX] = anchors[next];
  return leftX + (rightX - leftX) * (beat - leftBeat) / (rightBeat - leftBeat);
}

export function createPlaybackCursor() {
  let marker, target, anchors;
  const clear = () => {
    marker?.remove();
    target?.removeAttribute('data-playing');
    target = null;
  };

  return {
    clear,
    update(next, measure, beat) {
      if (!next || !measure) { clear(); return false; }
      const entered = next !== target || !marker?.isConnected;
      if (entered) {
        clear();
        target = next;
        marker ??= Object.assign(target.ownerDocument.createElement('span'), { className:'score-playhead' });
        marker.setAttribute('aria-hidden', 'true');
        target.setAttribute('data-playing', '');
        const engraved = JSON.parse(target.dataset.playbackAnchors ?? '[]');
        anchors = engraved.length > 1 ? engraved : [[measure.start, 0], [measure.start + measure.length, target.clientWidth - 2]];
        target.append(marker);
      }
      const x = playbackAnchorX(anchors, measure.start + beat);
      marker.style.transform = `translateX(${x.toFixed(2)}px)`;
      return entered;
    },
  };
}
