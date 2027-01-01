import {SCOPE} from './core.mjs';
export function createHandler({verify, rpc, resource, issuer}) {
  const metadataPath = '/.well-known/oauth-protected-resource';
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const send = (status, data) => { res.writeHead(status, {'Content-Type': 'application/json'}); res.end(JSON.stringify(data)); };
    if (req.url === metadataPath && req.method === 'GET') return send(200, {resource, authorization_servers: [issuer], scopes_supported: [SCOPE], bearer_methods_supported: ['header']});
    if (req.url !== '/mcp') return send(404, {error: 'Not found'});
    // Authentication precedes discovery, protocol parsing and any data access.
    try {
      if (!/^Bearer [^\s]+$/.test(req.headers.authorization || '')) throw new Error();
      await verify(req.headers.authorization.slice(7));
    } catch {
      res.setHeader('WWW-Authenticate', `Bearer resource_metadata="${new URL(metadataPath, resource)}", scope="${SCOPE}"`);
      return send(401, {error: 'Sign-in required'});
    }
    if (req.headers.origin && req.headers.origin !== new URL(resource).origin) return send(403, {error: 'Origin not allowed'});
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(405, {error: 'Method not allowed'}); }
    if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return send(415, {error: 'JSON required'});
    if (!req.headers.accept?.includes('application/json') || !req.headers.accept?.includes('text/event-stream')) return send(406, {error: 'MCP accept types required'});
    let raw = '';
    try {
      for await (const part of req) {
        raw += part.toString();
        if (Buffer.byteLength(raw) > 16384) return send(413, {error: 'Request too large'});
      }
      let body;
      try { body = JSON.parse(raw); } catch { return send(400, {error: 'Invalid JSON'}); }
      const result = await rpc(body);
      if (result === null) { res.writeHead(202); return res.end(); }
      return send(200, result);
    } catch { return send(500, {error: 'Staging request failed'}); }
  };
}
