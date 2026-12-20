// THROWAWAY PROTOTYPE: app-only Graph token for a tenant that has granted admin consent.
// npm run -s token                        prints the access token
// npm run -s token -- '/users?$top=5'     calls Graph with it and prints the response
const { CLIENT_ID, CLIENT_SECRET, TENANT_ID } = process.env;

function fail(message) {
  console.error(message);
  process.exit(1);
}

async function getToken() {
  const res = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(TENANT_ID)}/oauth2/v2.0/token`, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      scope: 'https://graph.microsoft.com/.default',
    }),
  });
  const body = await res.json();
  if (!res.ok) fail(`Token request failed (${res.status}): ${body.error}\n${body.error_description}`);
  return body;
}

async function main() {
  const missing = Object.entries({ CLIENT_ID, CLIENT_SECRET, TENANT_ID }).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) fail(`Missing in .env: ${missing.join(', ')}`);

  const path = process.argv[2];
  if (path && !path.startsWith('/')) fail('The Graph path must start with /, e.g. /users');

  const { access_token: token, expires_in: expiresIn } = await getToken();

  // Decoded for debugging only. Details go to stderr so stdout is just the token or Graph response.
  const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url'));
  console.error(`Tenant:      ${claims.tid}`);
  console.error(`Permissions: ${claims.roles?.join(', ') ?? 'NONE (no application permissions consented in this tenant)'}`);
  console.error(`Expires in:  ${Math.round(expiresIn / 60)} minutes\n`);

  if (!path) return console.log(token);

  const res = await fetch(`https://graph.microsoft.com/v1.0${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  console.error(`GET ${path} -> ${res.status}`);
  console.log(await res.text());
  if (!res.ok) process.exitCode = 1;
}

main().catch((err) => fail(`Request failed: ${err.message} ${err.cause?.message ?? ''}`));
