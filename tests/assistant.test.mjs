import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, knowledgeBase, STARTER_CHIPS } from '../assets/js/core/assistant.js';
import { SAMPLE_PROFILE, rankAll, DEFAULT_WEIGHTS } from '../assets/js/core/engine.js';
import { parseChatBody } from '../server/chat.js';

const P = structuredClone(SAMPLE_PROFILE);

test('greets and offers starter questions', () => {
  const r = answer('hello');
  assert.match(r.text, /NestBot/);
  assert.deepEqual(r.chips, STARTER_CHIPS);
});

test('best matches use the engine ranking', () => {
  const r = answer('show my best matches', { profile: P });
  const top = rankAll(P, DEFAULT_WEIGHTS).ranked[0];
  assert.ok(r.text.includes(top.l.title));
  assert.ok(r.text.includes(`£${top.c.total.toLocaleString('en-GB')}`));
  assert.ok(!r.text.includes('sample renter'), 'uses the real profile when given');
});

test('falls back to the sample renter when no profile', () => {
  assert.match(answer('top matches').text, /sample renter/);
});

test('scam check flags the Shoreditch bargain', () => {
  const r = answer('is the shoreditch bargain a scam?', { profile: P });
  assert.match(r.text, /Bright 1-bed, Shoreditch/);
  assert.match(r.text, /Serious warning signs/);
  assert.match(r.text, /below the local average/);
});

test('cheapest respects a price cap and skips scam listings', () => {
  const r = answer('cheapest homes under £1,200', { profile: P });
  assert.ok(!r.text.includes('great price'));
  const prices = [...r.text.matchAll(/£([\d,]+) a month all-in/g)].map((m) => Number(m[1].replace(/,/g, '')));
  assert.ok(prices.length > 0);
  assert.ok(prices.every((p) => p <= 1200));
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
});

test('area answers include zone and typical rents', () => {
  const r = answer('what is Brixton like?', { profile: P });
  assert.match(r.text, /zone 2/);
  assert.match(r.text, /Typical rents/);
});

test('compares two areas', () => {
  const r = answer('compare Brixton and Stratford', { profile: P });
  assert.match(r.text, /\*\*Brixton\*\*/);
  assert.match(r.text, /\*\*Stratford\*\*/);
});

test('explains a listing by id with full cost breakdown', () => {
  const r = answer('tell me about nm-109', { profile: P });
  assert.match(r.text, /Room in a professional share, Brixton/);
  assert.match(r.text, /All-in/);
  assert.equal(r.actions[0].href, 'app.html#plan-nm-109');
});

test('deposit rules', () => {
  const r = answer('how much deposit will I pay?');
  assert.match(r.text, /5 weeks/);
  assert.match(r.text, /1 week/);
});

test('guarantor limit uses income', () => {
  const r = answer('do I need a guarantor?', { profile: P });
  assert.match(r.text, /£1,080/); // 2,700 * 12 / 30
});

test('commute question to Canary Wharf ranks Canada Water first', () => {
  const r = answer('how long is the commute to canary wharf', { profile: P });
  assert.match(r.text.split('\n')[1], /Canada Water/);
});

test('unknown questions get a helpful fallback', () => {
  const r = answer('what is the meaning of life');
  assert.ok(r.chips.length);
});

test('knowledge base lists every listing and area', () => {
  const kb = knowledgeBase();
  assert.match(kb, /nm-101/);
  assert.match(kb, /nm-114 .*REMOVED/);
  assert.match(kb, /Wembley: zone 4/);
});

test('parseChatBody trims and validates', () => {
  assert.equal(parseChatBody({}), null);
  assert.equal(parseChatBody({ messages: [{ role: 'assistant', content: 'hi' }] }), null);
  const long = parseChatBody({ messages: Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `m${i} ${'x'.repeat(3000)}` })).concat([{ role: 'user', content: 'last' }]) });
  assert.ok(long.messages.length <= 12);
  assert.equal(long.messages[0].role, 'user');
  assert.ok(long.messages.every((m) => m.content.length <= 1500));
  assert.equal(long.messages.at(-1).content, 'last');
});
