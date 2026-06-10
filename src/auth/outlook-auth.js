/**
 * Outlook OAuth2 Authorization Helper
 * Run once to get your refresh token: npm run auth:outlook
 */

import http from 'http';
import 'dotenv/config';

const CLIENT_ID = process.env.OUTLOOK_CLIENT_ID;
const CLIENT_SECRET = process.env.OUTLOOK_CLIENT_SECRET;
const TENANT_ID = process.env.OUTLOOK_TENANT_ID || 'common';
const REDIRECT_URI = 'http://localhost:3000/auth/outlook/callback';

const SCOPES = [
  'https://graph.microsoft.com/Mail.ReadWrite',
  'https://graph.microsoft.com/Mail.Send',
  'offline_access',
].join(' ');

const authUrl = `https://login.microsoftonline.com/${TENANT_ID}/oauth2/v2.0/authorize?` +
  new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: REDIRECT_URI,
    scope: SCOPES,
    response_mode: 'query',
  });

console.log('Opening Outlook OAuth consent page...');
console.log('If it does not open automatically, visit:');
console.log(authUrl);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:3000');
  if (url.pathname !== '/auth/outlook/callback') return;

  const code = url.searchParams.get('code');
  if (!code) {
    res.end('Error: no code in callback');
    return;
  }

  try {
    const tokenRes = await fetch(
      `https://login.microsoftonline.com/${TENANT_ID}/oauth2/v2.0/token`,
      {
        method: 'POST',
        body: new URLSearchParams({
          client_id: CLIENT_ID,
          client_secret: CLIENT_SECRET,
          code,
          redirect_uri: REDIRECT_URI,
          grant_type: 'authorization_code',
        }),
      }
    );
    const tokens = await tokenRes.json();

    if (tokens.error) throw new Error(tokens.error_description);

    res.end('<h2>Outlook auth successful! Check your terminal.</h2>');
    console.log('\n✅ Outlook authorization successful!');
    console.log('Add this to your .env file:\n');
    console.log(`OUTLOOK_REFRESH_TOKEN=${tokens.refresh_token}`);
    server.close();
  } catch (err) {
    res.end(`Error: ${err.message}`);
    console.error('Auth error:', err);
  }
});

server.listen(3000, () => {
  try {
    const { default: open } = await import('open');
    open(authUrl);
  } catch {
    // open may not be available
  }
});
