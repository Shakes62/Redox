import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { searchStore } from './store-client.mjs';
import { verifyKapsoSignature, processKapsoWebhook } from './whatsapp.mjs';

const config = { storeUrl: process.env.STORE_URL, storeSecret: process.env.STORE_INTEGRATION_SECRET };
const accessSecret = process.env.BOT_ACCESS_SECRET;
if (!config.storeUrl || !config.storeSecret || config.storeSecret.length < 32) throw new Error('Set STORE_URL and STORE_INTEGRATION_SECRET (at least 32 characters).');
const target = new URL(config.storeUrl);
if (target.protocol !== 'https:' && !(target.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(target.hostname))) throw new Error('STORE_URL must use HTTPS except on localhost');
if (process.env.BOT_ENABLED === 'true') {
  const provider = (process.env.AI_PROVIDER || '').toLowerCase();
  if (!['claude', 'gemini'].includes(provider)) throw new Error('Set AI_PROVIDER=claude or AI_PROVIDER=gemini.');
  if (provider === 'claude' && !process.env.ANTHROPIC_API_KEY) throw new Error('Set ANTHROPIC_API_KEY for Claude.');
  if (provider === 'gemini' && !process.env.GEMINI_API_KEY) throw new Error('Set GEMINI_API_KEY for Gemini.');
  for (const name of ['KAPSO_API_KEY', 'KAPSO_WEBHOOK_SECRET', 'KAPSO_PHONE_NUMBER_ID']) if (!process.env[name]) throw new Error(`Set ${name} to enable WhatsApp.`);
}
const server = createServer(async (req, res) => {
  if (req.url === '/health' && req.method === 'GET') { res.writeHead(200); res.end('ok'); return; }
  if (req.url === '/webhooks/kapso' && req.method === 'POST') {
    if (process.env.BOT_ENABLED !== 'true') { res.writeHead(503); res.end('Bot paused'); return; }
    if (!process.env.KAPSO_WEBHOOK_SECRET || !process.env.KAPSO_API_KEY || !process.env.KAPSO_PHONE_NUMBER_ID) { res.writeHead(503); res.end('WhatsApp not configured'); return; }
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 1024 * 1024) { res.writeHead(413); res.end('Payload too large'); return; }
      chunks.push(chunk);
    }
    const rawBody = Buffer.concat(chunks);
    if (!verifyKapsoSignature(rawBody, req.headers['x-webhook-signature'])) { res.writeHead(401); res.end('Invalid signature'); return; }
    let payload;
    try { payload = JSON.parse(rawBody.toString('utf8')); } catch { res.writeHead(400); res.end('Invalid JSON'); return; }
    res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}');
    void processKapsoWebhook(payload, req.headers['x-webhook-event']).catch(error => console.error('Webhook processing failed:', error instanceof Error ? error.message : 'Unknown error'));
    return;
  }
  if (req.url !== '/mcp' || req.method !== 'POST') { res.writeHead(404); res.end(); return; }
  if (!accessSecret || accessSecret.length < 32) { res.writeHead(503); res.end('MCP access is not configured'); return; }
  const actual = Buffer.from(req.headers.authorization || '');
  const expected = Buffer.from(`Bearer ${accessSecret}`);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) { res.writeHead(401); res.end(); return; }
  if (process.env.BOT_ENABLED !== 'true') { res.writeHead(503); res.end('Bot paused'); return; }
  const mcp = new McpServer({ name: 'redox-whatsapp-bot', version: '1.0.0' });
  const result = value => ({ content: [{ type: 'text', text: JSON.stringify(value) }] });
  mcp.registerTool('search_products', { description: 'Fetch current products, stock by size and colour, prices in GHS, care and wholesale from the live website. No reservation is made.', inputSchema: { query: z.string().max(150).default(''), offset: z.number().int().min(0).max(10000).default(0) } }, async ({ query, offset }) => result(await searchStore(config, query, offset)));
  mcp.registerTool('store_policies', { description: 'Read approved store policies. Missing information must be referred to a human.', inputSchema: {} }, async () => result({ policies: await readFile(new URL('./policies.md', import.meta.url), 'utf8'), supportContact: process.env.SUPPORT_CONTACT || 'Not configured', checkout: new URL('/shop', config.storeUrl).href }));
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => { void mcp.close(); });
  try { await mcp.connect(transport); await transport.handleRequest(req, res); }
  catch { if (!res.headersSent) res.writeHead(500); res.end(); }
});
server.requestTimeout = 30000;
server.listen(Number(process.env.PORT || 3200), process.env.HOST || '127.0.0.1', () => console.log('REDOX bot service listening on', server.address().port));
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => server.close(() => process.exit(0)));
