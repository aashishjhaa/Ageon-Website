const crypto = require('crypto');

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_MAX = 5;
const DUPLICATE_TTL_MS = 5 * 60 * 1000; // 5 minutes

// Module-scoped stores (reset on cold starts; sufficient for serverless burst protection)
const ipHits = new Map();
const recentSubmissions = new Map();

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getClientIp(req) {
  const fwd = req.headers && (req.headers['x-forwarded-for'] || req.headers['x-real-ip']);
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function checkRateLimit(ip, now) {
  const hits = (ipHits.get(ip) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (hits.length >= RATE_LIMIT_MAX) {
    ipHits.set(ip, hits);
    return false;
  }
  hits.push(now);
  ipHits.set(ip, hits);
  return true;
}

function isDuplicate(fingerprint, now) {
  for (const [key, ts] of recentSubmissions.entries()) {
    if (now - ts > DUPLICATE_TTL_MS) recentSubmissions.delete(key);
  }
  const prev = recentSubmissions.get(fingerprint);
  if (prev && now - prev < DUPLICATE_TTL_MS) {
    return true;
  }
  return false;
}

function validatePayload(body) {
  if (!body || typeof body !== 'object') {
    return { error: 'Invalid request payload.' };
  }

  // Honeypot spam protection
  if (typeof body.company_fax === 'string' && body.company_fax.trim() !== '') {
    return { error: 'Submission rejected.' };
  }

  // Bot timing check (ignore if omitted by custom clients, reject impossibly fast fills)
  if (typeof body.submittedAfterMs === 'number' && body.submittedAfterMs < 1200) {
    return { error: 'Submission was too fast. Please try again.' };
  }

  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim();
  const company = String(body.company || body.business || '').trim();
  const phone = String(body.phone || '').trim();
  const website = String(body.website || '').trim();
  const message = String(body.message || '').trim();
  const categories = Array.isArray(body.categories)
    ? body.categories.map((c) => String(c || '').trim()).filter(Boolean).slice(0, 10)
    : [];

  if (name.length < 2 || name.length > 120) {
    return { error: 'Please provide your full name (2–120 characters).' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) {
    return { error: 'Please provide a valid email address.' };
  }
  if (company.length < 1 || company.length > 160) {
    return { error: 'Please provide your company name.' };
  }
  if (phone && phone.length > 40) {
    return { error: 'Phone number is too long.' };
  }
  if (website && website !== 'Not provided') {
    if (!/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(website) || website.length > 300) {
      return { error: 'Business website must be a valid http:// or https:// URL.' };
    }
  }
  if (message.length < 10 || message.length > 4000) {
    return { error: 'Please describe your business requirements (10–4000 characters).' };
  }

  return {
    data: {
      name,
      email,
      company,
      phone: phone && phone !== 'Not provided' ? phone : 'Not provided',
      website: website && website !== 'Not provided' ? website : 'Not provided',
      categories: categories.length ? categories : ['Not specified'],
      message
    }
  };
}

function buildEmailBodies(data) {
  const text = [
    'New Business Enquiry — Ageon',
    '============================',
    `Full Name: ${data.name}`,
    `Company: ${data.company}`,
    `Email: ${data.email}`,
    `Phone: ${data.phone}`,
    `Website: ${data.website}`,
    `Areas of Interest: ${data.categories.join(', ')}`,
    '',
    'Business Requirements / Message:',
    data.message
  ].join('\n');

  const html = `
    <div style="font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif; background:#090909; color:#ffffff; padding:32px;">
      <div style="max-width:600px; margin:0 auto; border:1px solid #262626; border-radius:12px; padding:28px; background:#000000;">
        <p style="font-size:11px; letter-spacing:0.16em; text-transform:uppercase; color:#858585; margin:0 0 8px;">AGEON // NEW ENQUIRY</p>
        <h2 style="margin:0 0 20px; font-size:22px; font-weight:600; color:#ffffff;">New Business Enquiry — Ageon</h2>
        <table style="width:100%; border-collapse:collapse; font-size:14px;">
          <tr><td style="padding:8px 0; color:#858585; width:140px;">Full Name</td><td style="padding:8px 0; color:#ffffff;">${escapeHtml(data.name)}</td></tr>
          <tr><td style="padding:8px 0; color:#858585;">Company</td><td style="padding:8px 0; color:#ffffff;">${escapeHtml(data.company)}</td></tr>
          <tr><td style="padding:8px 0; color:#858585;">Email</td><td style="padding:8px 0; color:#ffffff;">${escapeHtml(data.email)}</td></tr>
          <tr><td style="padding:8px 0; color:#858585;">Phone</td><td style="padding:8px 0; color:#ffffff;">${escapeHtml(data.phone)}</td></tr>
          <tr><td style="padding:8px 0; color:#858585;">Website</td><td style="padding:8px 0; color:#ffffff;">${escapeHtml(data.website)}</td></tr>
          <tr><td style="padding:8px 0; color:#858585;">Interests</td><td style="padding:8px 0; color:#ffffff;">${escapeHtml(data.categories.join(', '))}</td></tr>
        </table>
        <div style="margin-top:20px; padding-top:16px; border-top:1px solid #262626;">
          <p style="font-size:12px; text-transform:uppercase; letter-spacing:0.12em; color:#858585; margin:0 0 8px;">Business Requirements</p>
          <p style="margin:0; font-size:14px; line-height:1.65; color:#d4d4d8; white-space:pre-wrap;">${escapeHtml(data.message)}</p>
        </div>
      </div>
    </div>
  `.trim();

  return { text, html };
}

async function handler(req, res, deps = {}) {
  const fetchImpl = deps.fetch || global.fetch;
  const now = typeof deps.now === 'function' ? deps.now() : Date.now();

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  if (req.method !== 'POST') {
    res.statusCode = 405;
    return res.end(JSON.stringify({ error: 'Method not allowed.' }));
  }

  const ip = getClientIp(req);
  if (!checkRateLimit(ip, now)) {
    res.statusCode = 429;
    res.setHeader('Retry-After', '900');
    return res.end(JSON.stringify({ error: 'Too many requests. Please try again later.' }));
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      res.statusCode = 400;
      return res.end(JSON.stringify({ error: 'Malformed JSON body.' }));
    }
  }

  const validated = validatePayload(body);
  if (validated.error) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: validated.error }));
  }

  const data = validated.data;
  const fingerprint = crypto
    .createHash('sha256')
    .update(`${data.email.toLowerCase()}|${data.company.toLowerCase()}|${data.message.toLowerCase()}`)
    .digest('hex');

  if (isDuplicate(fingerprint, now)) {
    res.statusCode = 409;
    return res.end(JSON.stringify({ error: 'Duplicate enquiry detected. Your previous submission was already received.' }));
  }

  const apiKey = process.env.RESEND_API_KEY;
  const contactEmail = process.env.CONTACT_EMAIL;
  const fromEmail = process.env.CONTACT_FROM_EMAIL;

  if (!apiKey || !contactEmail || !fromEmail) {
    res.statusCode = 500;
    return res.end(JSON.stringify({ error: 'Contact service is not configured yet. Please email us directly.' }));
  }

  const { text, html } = buildEmailBodies(data);

  try {
    const response = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [contactEmail],
        reply_to: data.email,
        subject: 'New Business Enquiry — Ageon',
        html,
        text
      })
    });

    if (!response.ok) {
      res.statusCode = 502;
      return res.end(JSON.stringify({ error: 'Email delivery service rejected the request. Please try again or email us directly.' }));
    }

    recentSubmissions.set(fingerprint, now);
    const result = await response.json().catch(() => ({}));
    res.statusCode = 200;
    return res.end(JSON.stringify({ ok: true, id: result.id || null }));
  } catch (err) {
    res.statusCode = 502;
    return res.end(JSON.stringify({ error: 'Unable to reach email delivery service. Please try again shortly.' }));
  }
}

handler._resetStoresForTest = () => {
  ipHits.clear();
  recentSubmissions.clear();
};

module.exports = handler;
