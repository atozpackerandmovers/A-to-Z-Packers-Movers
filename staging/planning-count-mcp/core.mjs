export const PROJECT = 'azp-planning-mcp-test-20261205';
export const COLLECTION = 'fictionalPlanningSheets';
export const TEST_DATE = '2026-12-06';
export const EXPECTED = 3;
export const TOOL = 'count_planning_sheets';
export const SCOPE = 'planning:read';
export function dateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Invalid date');
  const d = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== value) throw new Error('Invalid date');
  return value;
}
export function countRows(rows, date) {
  dateKey(date);
  if (!Array.isArray(rows) || rows.length > 500) throw new Error('Source unavailable or exceeds safe limit');
  const ids = new Set();
  for (const r of rows) {
    // Fail instead of quietly omitting unexpected records or inventing a zero.
    if (r.synthetic !== true || r.module !== 'jobs' || typeof r.job_id !== 'string' || !r.job_id.trim()) throw new Error('Invalid staging data');
    dateKey(r.work_date);
    if (r.work_date === date) ids.add(r.job_id.trim());
  }
  return {date, timezone: 'Asia/Kolkata', count: ids.size, source: 'staging-fictional', basis: 'unique-job-id-by-work-date'};
}
export function validateProject(env) {
  if (env.STAGING_PROJECT_ID !== PROJECT || env.GOOGLE_CLOUD_PROJECT !== PROJECT || env.STAGING_ONLY !== 'true') throw new Error('Staging project configuration required');
  if (env.FIRESTORE_EMULATOR_HOST || env.FIREBASE_CONFIG || env.GOOGLE_APPLICATION_CREDENTIALS) throw new Error('Use dedicated managed staging identity; no override credentials/config');
}
export function strictObject(value, keys) {
  return value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
}
export function createRpc(loadRows) {
  return async function rpc(body) {
    const id = body?.id ?? null;
    const error = (code, message) => ({jsonrpc: '2.0', id, error: {code, message}});
    if (!body || Array.isArray(body) || body.jsonrpc !== '2.0' || typeof body.method !== 'string') return error(-32600, 'Invalid request');
    if (body.method === 'notifications/initialized' && !Object.hasOwn(body, 'id')) return null;
    if (!(typeof id === 'string' || typeof id === 'number')) return error(-32600, 'Request id required');
    let result;
    if (body.method === 'initialize') {
      const version = body.params?.protocolVersion;
      if (!['2025-03-26', '2025-06-18', '2025-11-25'].includes(version)) return error(-32602, 'Unsupported protocol');
      result = {protocolVersion: version, capabilities: {tools: {listChanged: false}}, serverInfo: {name: 'atoz-staging-planning-count', version: '0.1.0'}};
    } else if (body.method === 'ping') result = {};
    else if (body.method === 'tools/list') result = {tools: [{name: TOOL, description: 'Count fictional staging Planning Sheets by scheduled work date (Asia/Kolkata). No production data.', inputSchema: {type: 'object', properties: {date: {type: 'string', format: 'date'}}, required: ['date'], additionalProperties: false}, annotations: {readOnlyHint: true, destructiveHint: false, openWorldHint: false}}]};
    else if (body.method === 'tools/call') {
      if (!strictObject(body.params, ['name', 'arguments']) || body.params.name !== TOOL) return error(-32602, 'Only Planning count is allowed');
      if (!strictObject(body.params.arguments, ['date'])) return error(-32602, 'Only date is allowed');
      try { dateKey(body.params.arguments.date); } catch { return error(-32602, 'Use a real calendar date YYYY-MM-DD'); }
      try {
        const data = countRows(await loadRows(body.params.arguments.date), body.params.arguments.date);
        result = {content: [{type: 'text', text: JSON.stringify(data)}], structuredContent: data, isError: false};
      } catch { return error(-32603, 'Staging source unavailable; count not verified'); }
    } else return error(-32601, 'Method not allowed');
    return {jsonrpc: '2.0', id, result};
  };
}
