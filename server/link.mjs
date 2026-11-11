export function parseFigmaLink(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !['www.figma.com', 'figma.com'].includes(url.hostname)) throw new Error('Expected an HTTPS figma.com link');
  const match = url.pathname.match(/^\/(?:design|file)\/([a-zA-Z0-9]+)(?:\/|$)/);
  const rawId = url.searchParams.get('node-id');
  if (!match || !rawId || !/^\d+[-:]\d+$/.test(rawId)) throw new Error('Link must point to a Figma Design node or section');
  return { fileKey: match[1], nodeId: rawId.replace('-', ':') };
}
