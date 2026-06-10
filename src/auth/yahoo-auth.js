/**
 * Yahoo OAuth2 Authorization Helper
 * Run once to get your refresh token: npm run auth:yahoo
 *
 * Note: Yahoo also supports App Passwords (simpler for IMAP).
 * Set YAHOO_APP_PASSWORD in .env to skip OAuth entirely.
 */

import http from 'http';
import 'dotenv/config';

const CLIENT_ID = process.env.YAHOO_CLIENT_ID;
const CLIENT_SECRET = process.env.YAHOO_CLIENT_SECRET;
const REDIRECT_URI = process.env.YAHOO_REDIRECT_URI || 'http://localhost:3000/auth/yahoo/callback';

const authUrl = `https://api.login.yahoo.com/oauth2/request_auth?` +
  new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    language: 'en-us',
  });

console.log('Opening Yahoo OAuth consent page...');
console.log('If it does not open automatically, visit:');
console.log(authUrl);
console.log('\nAlternatively, use an App Password instead of OAuth:');
console.log('  Yahoo Account Security → Generate app password → set YAHOO_APP_PASSWORD in .env');

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:3000');
  if (url.pathname !== '/auth/yahoo/callback') return;

  const code = url.searchParams.get('code');
  if (!code) {
    res.end('Error: no code in callback');
    return;
  }

  try {
    const credentials = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64');
    const tokenRes = await fetch('https://api.login.yahoo.com/oauth2/get_token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        redirect_uri: REDIRECT_URI,
        code,
      }),
    });
    const tokens = await tokenRes.json();

    if (tokens.error) throw new Error(tokens.error_description);

    res.end('<h2>Yahoo auth successful! Check your terminal.</h2>');
    console.log('\n✅ Yahoo authorization successful!');
    console.log('Add this to your .env file:\n');
    console.log(`YAHOO_REFRESH_TOKEN=${tokens.refresh_token}`);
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
