import assert from 'node:assert/strict';
import test from 'node:test';
import {playbackAnchorX} from '../src/playback-cursor.mjs';

test('playback line follows engraved note positions with unequal beat spacing', () => {
  const anchors = [[12, 72], [12.5, 95], [13, 135], [15, 195], [16, 240]];
  assert.equal(playbackAnchorX(anchors, 10), 72);
  assert.equal(playbackAnchorX(anchors, 12.5), 95);
  assert.equal(playbackAnchorX(anchors, 12.75), 115);
  assert.equal(playbackAnchorX(anchors, 14), 165);
  assert.equal(playbackAnchorX(anchors, 16), 240);
  assert.equal(playbackAnchorX(anchors, 18), 240);
});
