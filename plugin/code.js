figma.showUI(__html__, { width: 360, height: 260, visible: false });
const fields = ['x','y','width','height','visible','opacity','rotation','relativeTransform','absoluteTransform','fills','strokes','strokeWeight','effects','cornerRadius','layoutMode','layoutSizingHorizontal','layoutSizingVertical','primaryAxisAlignItems','counterAxisAlignItems','itemSpacing','paddingTop','paddingRight','paddingBottom','paddingLeft','constraints','characters','fontSize','fontName','lineHeight','letterSpacing','textAlignHorizontal','textAutoResize','boundVariables','reactions'];
const motionFields = ['animations', 'manualKeyframeTracks', 'animationStyles', 'timelines'];
function readMotion(node) {
  const result = { available: false, data: {}, errors: [] };
  for (const field of motionFields) {
    try {
      const value = node[field];
      if (value === undefined || typeof value === 'symbol') continue;
      result.data[field] = JSON.parse(JSON.stringify(value));
      result.available = true;
    } catch (error) {
      result.errors.push({ field, message: String(error.message || error) });
    }
  }
  return result;
}
function serialise(node, depth, budget) {
  if (budget.left-- <= 0) return { id: node.id, truncated: true };
  const result = { id: node.id, name: node.name, type: node.type, motion: readMotion(node) };
  for (const field of fields) {
    try { const value = node[field]; if (value !== undefined && typeof value !== 'symbol') result[field] = JSON.parse(JSON.stringify(value)); } catch (_) {}
  }
  if ('children' in node) {
    result.childCount = node.children.length;
    if (depth > 0) {
      result.children = [];
      for (const child of node.children) { if (budget.left <= 0) { result.truncated = true; break; } result.children.push(serialise(child, depth - 1, budget)); }
    }
  }
  return result;
}
async function run(action, args) {
  if (action === 'selection') return { fileKey: figma.fileKey, document: figma.root.name, page: { id: figma.currentPage.id, name: figma.currentPage.name }, selection: figma.currentPage.selection.map(n => ({ id: n.id, name: n.name, type: n.type })) };
  if (action === 'pages') return figma.root.children.map(n => ({ id: n.id, name: n.name }));
  if (action === 'image') {
    if (typeof args.imageHash !== 'string') throw new Error('Invalid image hash');
    const image = figma.getImageByHash(args.imageHash);
    if (!image) throw new Error('Image not found');
    const bytes = await image.getBytesAsync();
    if (bytes.length > 20 * 1024 * 1024) throw new Error('Image exceeds 20 MB');
    return { base64: figma.base64Encode(bytes) };
  }
  if (!['node', 'export'].includes(action)) throw new Error('Unsupported read-only command');
  if (typeof args.nodeId !== 'string') throw new Error('Invalid node ID');
  const node = await figma.getNodeByIdAsync(args.nodeId.replace(/^(\d+)-(\d+)$/, '$1:$2'));
  if (!node) throw new Error('Node not found in the open file');
  if (action === 'node') {
    const depth = args.depth === undefined ? 3 : args.depth;
    if (!Number.isInteger(depth) || depth < 0 || depth > 8) throw new Error('Invalid depth');
    return serialise(node, depth, { left: 500 });
  }
  if (!('exportAsync' in node)) throw new Error('Node is not exportable');
  if (!['PNG','SVG'].includes(args.format)) throw new Error('Invalid format');
  const scale = args.scale === undefined ? 1 : args.scale;
  if (typeof scale !== 'number' || scale < 0.1 || scale > 2) throw new Error('Invalid scale');
  if (args.format === 'PNG' && (node.width * scale > 8192 || node.height * scale > 8192)) throw new Error('Export dimensions exceed 8192px; reduce scale');
  const bytes = await node.exportAsync(args.format === 'SVG' ? { format: 'SVG' } : { format: 'PNG', constraint: { type: 'SCALE', value: scale } });
  if (bytes.length > 20 * 1024 * 1024) throw new Error('Export exceeds 20 MB');
  return { format: args.format, base64: figma.base64Encode(bytes) };
}
figma.ui.onmessage = async message => {
  if (!message) return;
  if (message.type === 'ready') {
    try { figma.ui.postMessage({ type: 'settings', token: await figma.clientStorage.getAsync('pairing-token') || '' }); }
    catch (_) { figma.ui.postMessage({ type: 'settings', token: '' }); }
    return;
  }
  if (message.type === 'paired' && /^[a-f0-9]{64}$/.test(message.token)) {
    try { await figma.clientStorage.setAsync('pairing-token', message.token); } catch (_) {}
    figma.ui.hide(); return;
  }
  if (message.type === 'show') { figma.ui.show(); return; }
  if (message.type === 'hide') { figma.ui.hide(); return; }
  if (message.type === 'forget') { await figma.clientStorage.deleteAsync('pairing-token'); return; }
  if (message.type !== 'request' || !message.request) return;
  const request = message.request;
  console.log('[Figma Local MCP] Sandbox handling:', request.action);
  try { figma.ui.postMessage({ type: 'response', id: request.id, result: await run(request.action, request.args || {}) }); }
  catch (error) { figma.ui.postMessage({ type: 'response', id: request.id, error: String(error.message || error) }); }
};
