import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFigmaLink } from '../server/link.mjs';
test('accepts section links and rejects foreign hosts and missing nodes', () => {
  assert.deepEqual(parseFigmaLink('https://www.figma.com/design/abc123/Example?node-id=12-34&t=ignored'), { fileKey: 'abc123', nodeId: '12:34' });
  for (const url of ['https://figma.com.evil.test/design/abc?node-id=1-2', 'http://figma.com/design/abc?node-id=1-2', 'https://figma.com/design/abc']) assert.throws(() => parseFigmaLink(url));
});
