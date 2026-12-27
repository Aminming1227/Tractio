// Tractio lead response: forwards a form submission to Formspree, then sends
// the visitor an instant auto-reply through Resend. Nothing is stored.

const RESEND_URL = 'https://api.resend.com/emails';
const USER_AGENT = 'tractio-lead-response/1.0'; // Resend rejects requests without one

// Fields passed to Formspree. _subject and _gotcha (the spam honeypot) are the
// same hidden fields the existing site forms send.
const FORWARDED = ['name', 'email', 'business', 'message', '_subject', '_gotcha'];

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed' }, 405);

    let form;
    try {
      form = await request.formData();
    } catch {
      return json({ ok: false, error: 'Expected form data' }, 400);
    }

    const lead = {};
    for (const key of FORWARDED) {
      const value = form.get(key);
      lead[key] = typeof value === 'string' ? value.trim() : '';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) {
      return json({ ok: false, error: 'Please enter a valid email' }, 400);
    }

    // 1. The lead comes first. If this fails, say so, so the page can show the
    //    visitor the direct email address instead of a false confirmation.
    try {
      await forwardToFormspree(lead, request, env);
    } catch (err) {
      console.error('Formspree forward failed:', err.message);
      return json({ ok: false, error: 'Could not send your message' }, 502);
    }

    // 2. The auto-reply runs after the response, so it can neither delay nor
    //    fail the request. A filled honeypot means a bot: don't email anyone.
    if (!lead._gotcha) {
      ctx.waitUntil(
        sendAutoReply(lead, env).catch((err) => console.error('Auto-reply failed:', err.message))
      );
    }

    return json({ ok: true });
  },
};

async function forwardToFormspree(lead, request, env) {
  const body = new FormData();
  for (const key of FORWARDED) if (lead[key]) body.append(key, lead[key]);

  // Pass on where the form was submitted from, as the browser does today.
  const headers = { Accept: 'application/json', 'User-Agent': USER_AGENT };
  for (const h of ['Origin', 'Referer']) {
    const value = request.headers.get(h);
    if (value) headers[h] = value;
  }

  const res = await fetch(env.FORMSPREE_ENDPOINT, {
    method: 'POST',
    headers,
    body,
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
}

async function sendAutoReply(lead, env) {
  if (!env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not set');

  const res = await fetch(RESEND_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
      'User-Agent': USER_AGENT,
    },
    body: JSON.stringify({
      from: env.FROM_ADDRESS,
      to: [lead.email],
      reply_to: env.REPLY_TO,
      subject: 'Thanks for getting in touch',
      text: replyText(lead.name),
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status} ${await res.text()}`);
}

function replyText(rawName) {
  // Anyone can type anything here and have it emailed to any address, so keep
  // it to one short line and drop anything that looks like a link.
  const name = rawName.replace(/\s+/g, ' ').slice(0, 60).trim();
  const greeting = name && !/:\/\/|www\.|\//i.test(name) ? name : 'there';

  return `Hi ${greeting},

Got your message — thanks for reaching out. I'll come back to you properly today.

In the meantime, two things that'll speed this up:
 - What's your trade, and which towns do you cover?
 - Do you have a website now, or starting from scratch?

Just reply to this and I'll pick it up.

Amin
Tractio
`;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}
