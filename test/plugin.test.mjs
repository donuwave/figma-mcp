import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

test('plugin reads node data, bounds traversal and rejects mutations', async () => {
  const messages = [];
  const root = { id: '1:2', name: 'Frame', type: 'FRAME', width: 100, height: 50, children: [] };
  root.children = Array.from({length: 600}, (_,i) => ({id: `2:${i}`, name: 'Child', type: 'RECTANGLE'}));
  const figma = { root: {name:'Document', children:[]}, currentPage:{id:'0:1',name:'Page',selection:[root]}, showUI(){}, ui:{postMessage: x => messages.push(x)}, getNodeByIdAsync: async id => id === '1:2' ? root : null };
  vm.runInNewContext(readFileSync(new URL('../plugin/code.js', import.meta.url), 'utf8'), {figma,__html__:''});
  await figma.ui.onmessage({type:'request',request:{id:'one',action:'node',args:{nodeId:'1-2',depth:3}}});
  assert.equal(messages[0].result.children.length, 499);
  assert.equal(messages[0].result.truncated, true);
  await figma.ui.onmessage({type:'request',request:{id:'two',action:'delete',args:{}}});
  assert.match(messages[1].error, /Unsupported read-only/);
});
