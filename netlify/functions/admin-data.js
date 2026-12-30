const crypto = require('crypto');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://mnpgapvltdrpztnjmeie.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
const allowedTables = new Set([
  'konektem_payments',
  'konektem_codes',
  'konektem_logs',
  'konektem_presence',
  'konektem_support',
  'konektem_users',
  'konektem_data',
  'konektem_products',
  'konektem_sales'
]);

function response(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS'
    },
    body: JSON.stringify(body)
  };
}

function validAdminToken(token) {
  const secret = process.env.ADMIN_SESSION_SECRET;
  const parts = String(token || '').split('.');
  if (!secret || parts.length !== 3 || !parts[0] || !/^\d+$/.test(parts[1])) return false;
  const payload = `${parts[0]}.${parts[1]}`;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const supplied = Buffer.from(parts[2]);
  const expectedBuffer = Buffer.from(expected);
  return supplied.length === expectedBuffer.length
    && crypto.timingSafeEqual(supplied, expectedBuffer)
    && Number(parts[1]) > Date.now();
}

exports.handler = async function(event) {
  if (event.httpMethod === 'OPTIONS') return response(200, { ok: true });
  if (event.httpMethod !== 'POST') return response(405, { error: 'POST selman.' });
  if (!SUPABASE_KEY || !process.env.ADMIN_SESSION_SECRET) {
    return response(500, { error: 'Admin data function pa konfigire.' });
  }

  const token = String(event.headers.authorization || event.headers.Authorization || '')
    .replace(/^Bearer\s+/i, '');
  if (!validAdminToken(token)) return response(401, { error: 'Sesyon admin ekspire.' });

  let input;
  try {
    input = JSON.parse(event.body || '{}');
  } catch {
    return response(400, { error: 'JSON pa valab.' });
  }

  const path = typeof input.path === 'string' ? input.path : '';
  const table = path.split(/[?&]/, 1)[0];
  const method = String(input.method || 'GET').toUpperCase();
  if (!allowedTables.has(table) || path.includes('..') || path.length > 4096) {
    return response(400, { error: 'Resous admin pa otorize.' });
  }
  if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(method)) {
    return response(405, { error: 'Metòd sa a pa otorize.' });
  }

  let upstream;
  try {
    upstream = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      method,
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: typeof input.prefer === 'string' ? input.prefer : 'return=representation'
      },
      ...(input.body !== undefined ? { body: JSON.stringify(input.body) } : {})
    });
    const text = await upstream.text();
    let body;
    try {
      body = text ? JSON.parse(text) : [];
    } catch {
      body = { error: 'Repons Supabase la pa valab.' };
    }
    return {
      statusCode: upstream.status,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS'
      },
      body: JSON.stringify(body)
    };
  } catch (error) {
    console.error('[admin-data] Supabase request failed:', error.message);
    return response(502, { error: 'Demann Supabase la echwe.' });
  }
};
