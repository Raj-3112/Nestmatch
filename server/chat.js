// NestBot server side. With ANTHROPIC_API_KEY (or another Anthropic credential) set, questions go to
// Claude via the official SDK, grounded in the same listing data and the renter's computed matches.
// Without credentials, or on any API error, the built-in assistant answers instead.

import { answer, knowledgeBase } from '../assets/js/core/assistant.js';
import { rankAll, DEFAULT_WEIGHTS } from '../assets/js/core/engine.js';
import { cleanProfile } from '../assets/js/core/profile.js';
import { DESTINATIONS, PRIORITIES } from '../assets/js/data/listings.js';

const MODEL = process.env.NESTBOT_MODEL || 'claude-opus-5-5';

const SYSTEM = `You are NestBot, the assistant inside NestMatch, a university prototype that matches early-career renters to London homes.

How to answer:
- Use only the listing and area data below and the renter context in the user's message for any figure about a listing, area, cost or score. Do not invent listings, prices or landlords. All listings are fictional; say so if someone asks whether they are real.
- You may explain general renting rules in England (Tenant Fees Act 2019 caps: holding deposit 1 week's rent, security deposit 5 weeks' rent; deposit protection within 30 days in DPS, TDS or mydeposits; Right to Rent checks; council tax exemptions and the 25% single person discount). Say it is general information, not legal or financial advice, when the stakes are high.
- Keep replies under 150 words. Plain sentences, **bold** for key figures and "- " bullets for lists. No headings, tables or code.
- If a listing has scam warning signs (rent far below the area average, money before a viewing, off-platform contact, a holding deposit over 1 week, no deposit scheme, unverified landlord), say so clearly and advise never paying before viewing.
- Never ask for passwords, bank details or ID numbers. For anything unrelated to renting, steer back politely.
- Matching never uses age, gender, ethnicity, nationality, religion or benefits status, and landlords cannot pay to rank higher.`;

let clientPromise = null;
function hasCredentials() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.NESTBOT_USE_PROFILE === '1');
}
async function getClient() {
  if (!hasCredentials()) return null;
  if (!clientPromise) {
    clientPromise = import('@anthropic-ai/sdk')
      .then((m) => ({ Anthropic: m.default, client: new m.default({ maxRetries: 1, timeout: 45_000 }) }))
      .catch(() => null);
  }
  return clientPromise;
}

export async function chatStatus() {
  const c = await getClient();
  return { ai: Boolean(c), model: c ? MODEL : null };
}

function contextFor(profile, reports, paused) {
  if (!profile) return 'Renter context: the renter has not answered the matching questions yet.';
  const R = rankAll(profile, DEFAULT_WEIGHTS, reports, undefined, paused);
  const top = R.ranked.slice(0, 5).map((r) => `${r.l.id} ${r.l.title}: score ${r.score}/100, all-in £${r.c.total}/month (rent £${r.c.rent}, energy £${r.c.energy}, water £${r.c.water}, broadband £${r.c.broadband}, council tax £${r.c.council}, travel £${r.c.travel}), commute ${r.mins} min, trust ${r.t.level}`).join('\n');
  const risky = R.risky.map((r) => `${r.l.id} ${r.l.title}: ${r.t.flags.map((f) => f.text).join(' ')}`).join('\n');
  return `Renter context (from the app, computed by NestMatch):
Type ${profile.type}, ${profile.household === 'couple' ? 'couple' : 'living alone'}${profile.pet ? ', has a pet' : ''}; budget £${profile.budget} a month all-in; take-home ${profile.income ? `£${profile.income}` : 'not given'}; savings ${profile.savings ? `£${profile.savings}` : 'not given'}; travels to ${DESTINATIONS[profile.dest]} by ${profile.mode}, ${profile.days} days, max ${profile.maxCommute} min; priorities ${profile.priorities.map((k) => PRIORITIES[k]).join(', ') || 'none'}.
Top ranked matches:
${top || 'none'}
Left out for scam warnings:
${risky || 'none'}
Hidden by deal-breakers or budget: ${R.hidden.map((r) => r.l.title).join('; ') || 'none'}`;
}

/** messages: [{ role: 'user'|'assistant', content: string }], last one from the user. */
export async function chatReply({ messages, profile: rawProfile, reports = {}, paused = [] }) {
  const profile = rawProfile && typeof rawProfile === 'object' ? cleanProfile(rawProfile) : null;
  const last = messages[messages.length - 1].content;
  const c = await getClient();
  if (!c) return { mode: 'local', ...answer(last, { profile, reports, paused }) };

  const history = messages.slice(0, -1).map((m) => ({ role: m.role, content: m.content }));
  try {
    const response = await c.client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low' },
      system: [{ type: 'text', text: `${SYSTEM}\n\n${knowledgeBase()}`, cache_control: { type: 'ephemeral' } }],
      messages: [...history, { role: 'user', content: `${contextFor(profile, reports, paused)}\n\nQuestion: ${last}` }],
    });
    if (response.stop_reason === 'refusal') {
      return { mode: 'ai', text: 'I can\'t help with that one. Ask me about your matches, London areas, costs or renting rules.' };
    }
    const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    if (!text) return { mode: 'local', ...answer(last, { profile, reports, paused }) };
    return { mode: 'ai', text };
  } catch (err) {
    const { Anthropic } = c;
    if (err instanceof Anthropic.AuthenticationError) console.error('NestBot: Anthropic credentials were rejected; using the built-in assistant.');
    else if (err instanceof Anthropic.RateLimitError) console.error('NestBot: rate limited by the API; using the built-in assistant.');
    else if (err instanceof Anthropic.APIError) console.error(`NestBot: API error ${err.status}; using the built-in assistant.`);
    else console.error('NestBot: could not reach the API; using the built-in assistant.');
    return { mode: 'local', ...answer(last, { profile, reports, paused }) };
  }
}

// Validates and trims the request body. Returns null when it is unusable.
export function parseChatBody(body) {
  if (!body || !Array.isArray(body.messages) || !body.messages.length) return null;
  const msgs = body.messages.slice(-12).map((m) => ({
    role: m && m.role === 'assistant' ? 'assistant' : 'user',
    content: String(m && m.content ? m.content : '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, 1500),
  })).filter((m) => m.content.trim());
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return null;
  return { messages: msgs, profile: body.profile && typeof body.profile === 'object' ? body.profile : null };
}
