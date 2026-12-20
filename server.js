// THROWAWAY PROTOTYPE: validates the Entra admin consent redirect flow.
// Run: fill in .env, then npm start
const http = require('node:http');
const crypto = require('node:crypto');

const { CLIENT_ID, PORT = '3000' } = process.env;
if (!CLIENT_ID) {
  console.error('Missing CLIENT_ID. Set it in .env, then run: npm start');
  process.exit(1);
}

// Must exactly match a "Web" redirect URI on the app registration.
const REDIRECT_URI = `http://localhost:${PORT}/callback`;

const GUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const log = (event, data) =>
  console.log(`[${new Date().toISOString()}] ${event}`, JSON.stringify(data, null, 2));

function sendPage(res, status, title, body) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>${title}</title>
<style>body{font-family:system-ui;max-width:40rem;margin:4rem auto;padding:0 1rem}button{font:inherit;padding:.6rem 1rem}</style>
</head>
<body><h1>${title}</h1>${body}</body>
</html>`);
}

function connect(res) {
  // Ties the callback to the browser that started the flow.
  const state = crypto.randomUUID();
  const url = new URL('https://login.microsoftonline.com/organizations/v2.0/adminconsent');
  url.search = new URLSearchParams({
    client_id: CLIENT_ID,
    // .default = everything configured under "API permissions" on the app registration.
    scope: 'https://graph.microsoft.com/.default',
    redirect_uri: REDIRECT_URI,
    state,
  });
  log('Redirecting to Entra', { url: url.href });
  res.writeHead(302, {
    Location: url.href,
    'Set-Cookie': `state=${state}; HttpOnly; SameSite=Lax; Path=/; Max-Age=3600`,
  });
  res.end();
}

function callback(req, res, query) {
  const response = Object.fromEntries(query);
  const expectedState = /(?:^|;\s*)state=([^;]+)/.exec(req.headers.cookie ?? '')?.[1];
  const stateValid = Boolean(expectedState) && response.state === expectedState;
  log('Response from Entra', { stateValid, response });

  const fail = (code, description) => {
    log('FAILED', { code, description });
    sendPage(res, 400, 'Connection failed',
      `<p><strong>${escapeHtml(code)}</strong></p><p>${escapeHtml(description)}</p><p><a href="/">Try again</a></p>`);
  };

  // Check error first: Entra can send admin_consent=True on errors too.
  if (response.error) return fail(response.error, response.error_description ?? 'No description given');
  if (!stateValid) return fail('state_mismatch', 'This response does not match a request started in this browser.');
  if (response.admin_consent?.toLowerCase() !== 'true' || !GUID.test(response.tenant ?? '')) {
    return fail('unexpected_response', 'Entra did not return admin consent and a tenant ID.');
  }

  log('SUCCESS', { tenantId: response.tenant });
  res.setHeader('Set-Cookie', 'state=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  sendPage(res, 200, 'Connected', `<p>Tenant ID: <code>${escapeHtml(response.tenant)}</code></p><p><a href="/">Back</a></p>`);
}

http.createServer((req, res) => {
  const { pathname, searchParams } = new URL(req.url, 'http://localhost');
  if (pathname === '/') {
    return sendPage(res, 200, 'Connect Microsoft 365',
      '<p>Sign in as an administrator to grant this app access to your organisation.</p><form action="/connect"><button>Connect as admin</button></form>');
  }
  if (pathname === '/connect') return connect(res);
  if (pathname === '/callback') return callback(req, res, searchParams);
  sendPage(res, 404, 'Not found', '<p><a href="/">Home</a></p>');
}).listen(PORT, 'localhost', () => {
  console.log(`Open http://localhost:${PORT}`);
  console.log(`Redirect URI to register in Entra: ${REDIRECT_URI}`);
});
