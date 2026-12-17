import {createServer} from 'node:http';
import {initializeApp, applicationDefault} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {validateProject, PROJECT, COLLECTION, createRpc} from './core.mjs';
import {createHandler} from './http.mjs';
import {createVerifier} from './auth.mjs';
validateProject(process.env);
const resource = process.env.MCP_RESOURCE;
if (new URL(resource).pathname !== '/mcp' || new URL(resource).search || new URL(resource).hash || new URL(resource).username || new URL(resource).password) throw new Error('Exact HTTPS MCP resource required');
const issuer = process.env.OAUTH_ISSUER;
const buildVerifier = createVerifier({issuer, audience: resource, subjects: (process.env.OAUTH_ALLOWED_SUBJECTS || '').split(',').filter(Boolean)});
const verify = await buildVerifier(process.env.OAUTH_JWKS_URL);
const db = getFirestore(initializeApp({projectId: PROJECT, credential: applicationDefault()}));
const rpc = createRpc(async date => {
  // Only this synthetic collection, default staging database, fixed date field.
  const snapshot = await db.collection(COLLECTION).where('work_date', '==', date).limit(501).get();
  return snapshot.docs.map(doc => doc.data());
});
const server = createServer(createHandler({verify, rpc, resource, issuer}));
server.requestTimeout = 15000;
server.headersTimeout = 10000;
server.listen(Number(process.env.PORT || 3000), '0.0.0.0');
