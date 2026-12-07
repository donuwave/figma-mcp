export async function readFigmaRestNode(target, depth, token) {
  if (!token) throw new Error('Set FIGMA_ACCESS_TOKEN with the file_content:read scope.');

  const { fileKey, nodeId } = target;
  const url = new URL(`https://api.figma.com/v1/files/${fileKey}/nodes`);
  url.searchParams.set('ids', nodeId);
  url.searchParams.set('depth', String(Math.max(1, depth)));

  const response = await fetch(url, {
    headers: { 'X-Figma-Token': token },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const retryAfter = response.headers.get('retry-after');
    const retryHint = response.status === 429 && retryAfter ? ` Retry-After: ${retryAfter}.` : '';
    throw new Error(`Figma REST API returned HTTP ${response.status}.${retryHint}`);
  }

  const file = await response.json();
  const node = file.nodes?.[nodeId]?.document;
  if (!node) throw new Error('Node not found in the Figma file.');

  if (depth === 0) delete node.children;

  return { target, source: 'rest', fileIdentityVerified: true, document: file.name, node };
}
