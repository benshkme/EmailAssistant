/**
 * Gmail OAuth2 Authorization Helper
 * Run once to get your refresh token: npm run auth:gmail
 */

import { google } from 'googleapis';
import http from 'http';
import open from 'open';
import 'dotenv/config';

const oauth2Client = new google.auth.OAuth2(
  process.env.GMAIL_CLIENT_ID,
  process.env.GMAIL_CLIENT_SECRET,
  'http://localhost:3000/auth/gmail/callback'
);

const SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.send',
];

const authUrl = oauth2Client.generateAuthUrl({
  access_type: 'offline',
  scope: SCOPES,
  prompt: 'consent',
});

console.log('Opening Gmail OAuth consent page...');
console.log('If it does not open automatically, visit:', authUrl);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:3000');
  if (url.pathname !== '/auth/gmail/callback') return;

  const code = url.searchParams.get('code');
  if (!code) {
    res.end('Error: no code in callback');
    return;
  }

  try {
    const { tokens } = await oauth2Client.getToken(code);
    res.end('<h2>Gmail auth successful! Check your terminal for the refresh token.</h2>');
    console.log('\n✅ Gmail authorization successful!');
    console.log('Add this to your .env file:\n');
    console.log(`GMAIL_REFRESH_TOKEN=${tokens.refresh_token}`);
    server.close();
  } catch (err) {
    res.end(`Error: ${err.message}`);
    console.error('Auth error:', err);
  }
});

server.listen(3000, () => {
  try {
    open(authUrl);
  } catch {
    // open may not be available
  }
});
