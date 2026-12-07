// NestBot: the built-in rental assistant. Pure functions over the listing data and the matching
// engine, so it works offline, in the browser and in tests. Every figure it quotes is computed,
// never invented. Replies are { text, actions?, chips? } where text supports **bold** and "- " lists.

import { LISTINGS, AREAS, KIND, DESTINATIONS, MONTHS, PRIORITIES } from '../data/listings.js';
import { rankAll, evaluate, costs, commuteMinutes, trust, matchLabel, needsGuarantor, DEFAULT_WEIGHTS, SAMPLE_PROFILE } from './engine.js';

const gbp = (n) => `£${Math.round(Number(n) || 0).toLocaleString('en-GB')}`;
const norm = (s) => String(s || '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
const has = (q, ...words) => words.some((w) => q.includes(w));

export const STARTER_CHIPS = ['Show my best matches', 'Cheapest homes', 'Is the Shoreditch bargain a scam?', 'How much deposit will I pay?', 'Compare Brixton and Stratford'];

function profileOrSample(profile) {
  return profile && profile.budget ? { profile, sample: false } : { profile: structuredClone(SAMPLE_PROFILE), sample: true };
}

function findAreas(q) {
  return Object.keys(AREAS).filter((a) => q.includes(a.toLowerCase()) || (a === 'Canada Water' && q.includes('canada')));
}

function findListings(q) {
  const ids = q.match(/nm-\d{3}/g) || [];
  const byId = LISTINGS.filter((l) => ids.includes(l.id));
  if (byId.length) return byId;
  // Match on distinctive words in the title ("penthouse", "warehouse", "garden flat", "georgian").
  const keys = ['penthouse', 'warehouse', 'garden flat', 'georgian', 'victorian', 'terrace', 'balcony', 'bargain', 'great price', 'house share', 'professional share'];
  const hit = keys.filter((k) => q.includes(k));
  if (hit.length) return LISTINGS.filter((l) => !l.policyBlock && hit.some((k) => (`${l.title} ${l.blurb}`).toLowerCase().includes(k === 'bargain' ? 'great price' : k)));
  return [];
}

function listLine(r, i) {
  return `- **${i ? `${i}. ` : ''}${r.l.title}**: ${gbp(r.c.total)} a month all-in (${gbp(r.l.rent)} rent), ${r.mins ? `${r.mins} min commute, ` : ''}score ${r.score}/100`;
}

function sampleNote(sample) {
  return sample ? '\n\nI used the sample renter (graduate, £1,900 all-in, 35 min to Bank). Answer the 5 questions in **Find my nest** and I will use your own answers.' : '';
}

const KNOWLEDGE = [
  { keys: ['book', 'booking', 'viewing', 'view the', 'visit the', 'see the flat', 'see the home', 'reserve'], reply: () => ({ text: 'To book a viewing:\n- Open a home and tap **Plan a viewing**.\n- In **Book a viewing**, choose in person or live video, a day and a free time, and add a note if you like.\n- Tap **Request**. The landlord confirms or declines, and you see the status on the viewing plan and under **Account › Your viewings**.\nYou need to be signed in. Booking is free: never pay a holding deposit before you have seen the home.', actions: [{ label: 'Open my matches', href: 'app.html#results' }] }) },
  { keys: ['deposit', 'holding deposit', 'tenant fees'], reply: () => ({ text: 'In England the **Tenant Fees Act 2019** caps what you can be asked for:\n- **Holding deposit:** no more than 1 week\'s rent, and it must be refunded or put towards rent.\n- **Security deposit:** no more than 5 weeks\' rent (when annual rent is under £50,000).\n- The landlord must protect it in **DPS, TDS or mydeposits** within 30 days and give you the details.\n- Fees for viewings, references or check-in are banned.' }) },
  { keys: ['council tax'], reply: () => ({ text: 'Council tax is charged by the borough and depends on the property\'s band.\n- **Full-time students** are exempt.\n- **Living alone** gets a 25% single person discount.\n- In a house share it is usually split between everyone, unless bills (including council tax) are included in the rent.\nNestMatch adds your share to every all-in cost.' }) },
  { keys: ['guarantor'], reply: (p) => {
    const inc = Number(p.income);
    return { text: `Many London agents want your **annual income to be at least 30 times the monthly rent**, otherwise they ask for a UK guarantor (often a parent) or a guarantor service.${inc ? `\n\nWith ${gbp(inc)} take-home a month, homes up to about **${gbp((inc * 12) / 30)} rent** pass that check without a guarantor.` : '\n\nAdd your income in **Find my nest** and I can tell you your limit.'}` };
  } },
  { keys: ['right to rent', 'documents', 'what do i need', 'paperwork', 'id check'], reply: () => ({ text: 'Have these ready before a viewing so you can move fast:\n- **Photo ID or a share code** for the Right to Rent check.\n- **Proof of income:** an offer letter, contract or 3 months of payslips.\n- **3 months of bank statements.**\n- **Guarantor details** if your income is under 30x the rent.\n- Students: proof of enrolment for council tax exemption.' }) },
  { keys: ['epc', 'energy rating', 'bills cost', 'energy bill'], reply: () => ({ text: 'The **EPC rating** (A best, G worst) drives your energy bill. NestMatch estimates a 1-bed at about **£65 a month for B, £80 for C, £100 for D and £130 for E**, scaled for home size. Landlords must show the EPC before you sign, and must normally rate E or better to let.' }) },
  { keys: ['no dss', 'benefits', 'discriminat'], reply: () => ({ text: 'Refusing renters because they receive benefits ("No DSS") is unlawful discrimination. NestMatch removes listings that say it, and never uses benefits, age, gender, ethnicity, nationality or religion to rank homes.' }) },
  { keys: ['how does', 'how do you rank', 'score work', 'how is the score', 'algorithm', 'why this score'], reply: () => ({ text: 'Every home gets four scores out of 100:\n- **Affordability:** all-in cost against your budget (and income, if you add it).\n- **Commute:** journey time against your limit.\n- **Lifestyle:** your priorities, with the first counting most.\n- **Home fit:** furniture, size and move date.\nYour weights decide how much each counts (40/30/20/10 by default). Deal-breakers hide homes, serious scam warnings take homes out of the ranking, and landlords cannot pay to move up.' }) },
  { keys: ['privacy', 'my data', 'delete my'], reply: () => ({ text: 'As a guest your answers stay in this browser tab and disappear when you close it. With an account they are saved to your NestMatch account, and you can see or delete everything under **Account**.', actions: [{ label: 'Open account', href: 'app.html#account' }] }) },
];

export function answer(message, { profile: given, reports = {}, paused = [] } = {}) {
  const q = norm(message);
  const { profile, sample } = profileOrSample(given);
  const R = rankAll(profile, DEFAULT_WEIGHTS, reports, undefined, paused);
  const visible = [...R.ranked, ...R.risky];

  if (!q) return { text: 'Ask me anything about renting in London or your matches.', chips: STARTER_CHIPS };

  if (/^(hi|hey|hello|yo|hiya|good (morning|afternoon|evening))\b/.test(q) || has(q, 'what can you do', 'help me', 'who are you')) {
    return { text: 'Hi, I\'m **NestBot**. I can find your best matches, the cheapest homes, compare areas, explain any score or cost, check a listing for scam signs, and tell you what deposits and documents to expect.', chips: STARTER_CHIPS };
  }

  // Scam / safety checks on a named listing or area.
  if (has(q, 'scam', 'safe', 'legit', 'trust', 'dodgy', 'suspicious', 'fraud')) {
    let targets = findListings(q);
    const areas = findAreas(q);
    if (!targets.length && areas.length) targets = LISTINGS.filter((l) => areas.includes(l.area) && !l.policyBlock);
    if (!targets.length) targets = LISTINGS.filter((l) => !l.policyBlock && trust(l, reports[l.id] || 0).level !== 'low');
    const lines = targets.slice(0, 4).map((l) => {
      const t = trust(l, reports[l.id] || 0);
      const head = t.level === 'high' ? 'Serious warning signs' : t.level === 'medium' ? 'Things to check' : 'No warning signs';
      const why = t.flags.slice(0, 3).map((f) => `  - ${f.text}`).join('\n');
      return `- **${l.title}** (${gbp(l.rent)}): ${head}${why ? `\n${why}` : ''}`;
    });
    return { text: `${lines.join('\n')}\n\nGolden rule: never pay anything before you have viewed the home in person or on a live video call with the agent.`, actions: [{ label: 'See trust checks in my matches', href: 'app.html#results' }] };
  }

  // Compare two areas or listings.
  if (has(q, 'compare', ' vs ', 'versus', 'difference between', ' or ')) {
    const areas = findAreas(q);
    if (areas.length >= 2) {
      const rows = areas.slice(0, 3).map((a) => {
        const z = AREAS[a];
        const pseudo = { area: a, kind: 'studio', rent: z.avg.studio, epc: 'C', band: 'B', bills: false };
        const c = costs(pseudo, profile); const m = commuteMinutes(pseudo, profile);
        const matches = visible.filter((r) => r.l.area === a).length;
        return `- **${a}** (zone ${z.zone}): studio about ${gbp(c.total)} all-in, ${profile.dest === 'none' ? 'no commute' : `${m} min to ${DESTINATIONS[profile.dest]}`}, known for ${z.tags.map((t) => PRIORITIES[t].toLowerCase()).join(', ')}. ${matches} of your matches.`;
      });
      return { text: `${rows.join('\n')}${sampleNote(sample)}` };
    }
    const ls = findListings(q);
    if (ls.length >= 2) {
      const rows = ls.slice(0, 3).map((l) => listLine(evaluate(l, profile, DEFAULT_WEIGHTS, reports[l.id] || 0)));
      return { text: rows.join('\n'), actions: [{ label: 'Open compare', href: 'app.html#compare' }] };
    }
  }

  // A named listing: explain it.
  const named = findListings(q);
  if (named.length === 1 || (named.length && has(q, 'tell me about', 'explain', 'what about', 'how much is'))) {
    const r = evaluate(named[0], profile, DEFAULT_WEIGHTS, reports[named[0].id] || 0);
    const l = r.l;
    return {
      text: `**${l.title}** (${KIND[l.kind]}, zone ${AREAS[l.area].zone})\n- All-in: **${gbp(r.c.total)} a month** (rent ${gbp(r.c.rent)}, energy ${gbp(r.c.energy)}, water ${gbp(r.c.water)}, broadband ${gbp(r.c.broadband)}, council tax ${gbp(r.c.council)}, travel ${gbp(r.c.travel)})\n- Up front: ${gbp(r.c.upfront)} (5-week deposit plus first month)\n- Score: **${r.score}/100**, ${matchLabel(r.score).toLowerCase()} (affordability ${r.parts.afford}, commute ${r.parts.commute}, lifestyle ${r.parts.life}, fit ${r.parts.fit})\n- Trust: ${r.t.level === 'low' ? 'no warning signs' : r.t.flags.map((f) => f.text).join(' ')}${sampleNote(sample)}`,
      actions: [{ label: 'Plan a viewing', href: `app.html#plan-${l.id}` }],
    };
  }

  // Area questions: listings, costs and commute for an area.
  const areas = findAreas(q);
  if (areas.length) {
    const a = areas[0]; const z = AREAS[a];
    const inArea = visible.filter((r) => r.l.area === a);
    const hidden = R.hidden.filter((r) => r.l.area === a);
    const pseudo = { area: a, kind: 'studio', rent: z.avg.studio, epc: 'C', band: 'B', bills: false };
    const mins = commuteMinutes(pseudo, profile);
    const head = `**${a}** is in Travelcard zone ${z.zone}, ${profile.dest === 'none' ? '' : `about ${mins} min to ${DESTINATIONS[profile.dest]}, `}known for ${z.tags.map((t) => PRIORITIES[t].toLowerCase()).join(', ')}. Typical rents: studio ${gbp(z.avg.studio)}, 1-bed ${gbp(z.avg.one)}, room ${gbp(z.avg.room)}.`;
    const body = inArea.length ? `\n\nYour matches there:\n${inArea.map((r) => listLine(r)).join('\n')}` : `\n\nNone of your current matches are in ${a}.${hidden.length ? ` ${hidden.length} home${hidden.length > 1 ? 's were' : ' was'} hidden by your deal-breakers or budget.` : ''}`;
    return { text: head + body + sampleNote(sample), actions: [{ label: `Show ${a} on the map`, href: 'app.html#results' }] };
  }

  // Cheapest / under a price.
  const priceMatch = q.match(/(under|below|less than|max|up to)\s*£?\s*([\d,]+)/);
  if (priceMatch || has(q, 'cheap', 'lowest', 'affordable', 'budget friendly')) {
    const cap = priceMatch ? Number(priceMatch[2].replace(/,/g, '')) : Infinity;
    const pool = LISTINGS.filter((l) => !l.policyBlock && !paused.includes(l.id)).map((l) => evaluate(l, profile, DEFAULT_WEIGHTS, reports[l.id] || 0)).filter((r) => r.t.level !== 'high' && r.c.total <= cap).sort((x, y) => x.c.total - y.c.total);
    if (!pool.length) return { text: `Nothing comes in under ${gbp(cap)} a month all-in. The cheapest safe home is ${gbp(LISTINGS.filter((l) => !l.policyBlock).map((l) => costs(l, profile).total).sort((x, y) => x - y)[0])}. Rooms in shared houses are usually the cheapest way to live in London.` };
    return { text: `Cheapest homes${Number.isFinite(cap) ? ` under ${gbp(cap)} all-in` : ''} (scam-flagged homes left out):\n${pool.slice(0, 4).map((r) => listLine(r)).join('\n')}${sampleNote(sample)}` };
  }

  // Commute questions.
  if (has(q, 'commute', 'travel', 'tube', 'journey', 'how far', 'how long', 'closest', 'nearest')) {
    const dest = q.includes('wharf') ? 'wharf' : (q.includes('king') ? 'kx' : (q.includes('bank') || q.includes('city') ? 'city' : profile.dest === 'none' ? 'city' : profile.dest));
    const p2 = { ...profile, dest };
    const rows = Object.keys(AREAS).map((a) => ({ a, m: commuteMinutes({ area: a }, p2) })).sort((x, y) => x.m - y.m).slice(0, 5);
    return { text: `Quickest areas to **${DESTINATIONS[dest]}** by ${p2.mode === 'public' ? 'Tube, rail or bus' : p2.mode}:\n${rows.map((r) => `- **${r.a}**: about ${r.m} min (zone ${AREAS[r.a].zone})`).join('\n')}\n\nFares are capped at the monthly Travelcard for the zone, and NestMatch adds them to every all-in cost.` };
  }

  // Best matches.
  if (has(q, 'best', 'top', 'match', 'recommend', 'suggest', 'where should i', 'which home', 'show me')) {
    if (!R.ranked.length) return { text: 'None of the homes fit every answer right now. Try a higher budget, a longer commute or fewer deal-breakers.', actions: [{ label: 'Edit my answers', href: 'app.html#review' }] };
    return { text: `Your top matches:\n${R.ranked.slice(0, 3).map((r, i) => listLine(r, i + 1)).join('\n')}${R.risky.length ? `\n\n${R.risky.length} home${R.risky.length > 1 ? 's' : ''} with serious scam warnings ${R.risky.length > 1 ? 'were' : 'was'} left out of the ranking.` : ''}${sampleNote(sample)}`, actions: [{ label: 'Open my matches', href: sample ? 'app.html#sample' : 'app.html#results' }] };
  }

  // Pets, couples, furnished, bills.
  if (has(q, 'pet', 'dog', 'cat')) {
    const ok = LISTINGS.filter((l) => l.pets && !l.policyBlock);
    return { text: `${ok.length} homes allow pets:\n${ok.map((l) => `- **${l.title}**: ${gbp(l.rent)} rent`).join('\n')}\n\nTick "I have a pet" in step 1 and homes that don't allow pets are hidden automatically.` };
  }
  if (has(q, 'bills included', 'bills inc', 'all bills')) {
    const ok = LISTINGS.filter((l) => l.bills && !l.policyBlock);
    return { text: `Bills are included at:\n${ok.map((l) => `- **${l.title}**: ${gbp(l.rent)} a month`).join('\n')}` };
  }
  if (has(q, 'move in', 'available', 'when can')) {
    return { text: `Availability:\n${LISTINGS.filter((l) => !l.policyBlock).map((l) => `- **${l.title}**: from ${MONTHS[l.avail]}`).join('\n')}` };
  }
  if (has(q, 'afford', 'how much can', 'what can i afford', 'income')) {
    const inc = Number(profile.income);
    if (!inc) return { text: 'Add your monthly take-home pay in **Find my nest** and I will work out what you can afford. A common rule is to keep housing (rent plus bills) under 40% of take-home pay.' };
    const g = needsGuarantor(1500, inc);
    return { text: `With ${gbp(inc)} take-home a month:\n- Keeping housing under **40%** means about **${gbp(inc * 0.4)} all-in**.\n- At **50%** (${gbp(inc * 0.5)}) money gets tight.\n- To avoid a guarantor, rent should stay under about **${gbp((inc * 12) / 30)}**.${g === null ? '' : ''}` };
  }

  for (const k of KNOWLEDGE) if (k.keys.some((w) => q.includes(w))) return k.reply(profile);

  return {
    text: 'I can answer questions about your matches, London areas, costs, deposits, documents and scam checks. Try one of these:',
    chips: STARTER_CHIPS,
  };
}

// The facts the Claude-backed assistant is given (kept stable so the prompt prefix caches).
export function knowledgeBase() {
  const areas = Object.entries(AREAS).map(([a, z]) => `${a}: zone ${z.zone}; minutes to Bank ${z.commute.city}, Canary Wharf ${z.commute.wharf}, King's Cross ${z.commute.kx}; typical rent studio £${z.avg.studio}, 1-bed £${z.avg.one}, 2-bed £${z.avg.two}, room £${z.avg.room}; known for ${z.tags.join(', ')}`).join('\n');
  const listings = LISTINGS.map((l) => `${l.id} | ${l.title} | ${KIND[l.kind]} | rent £${l.rent} | EPC ${l.epc} | bills ${l.bills ? 'included' : 'extra'} | ${l.furnished ? 'furnished' : 'unfurnished'} | pets ${l.pets ? 'yes' : 'no'} | available ${MONTHS[l.avail]} | landlord ${l.landlord}${l.verified ? ' (verified)' : ' (unverified)'} | deposit scheme ${l.scheme || 'none named'}${l.policyBlock ? ' | REMOVED: ' + l.policyBlock : ''}`).join('\n');
  return `AREAS\n${areas}\n\nLISTINGS (fictional)\n${listings}`;
}
