// Input rules shared by the browser and the server, so both enforce the same limits.

export const MIN_PASSWORD = 10;
export const MAX_PASSWORD = 128;
export const MAX_NAME = 40;

const COMMON = ['password', 'password1', 'password123', '123456789', '1234567890', 'qwertyuiop', 'iloveyou', 'letmein', 'welcome1', 'birmingham', 'nestmatch', 'qwerty123', 'abc123456', 'password12'];

export const normEmail = (e) => String(e ?? '').trim().toLowerCase();

export function validEmail(e) {
  const v = normEmail(e);
  return v.length >= 6 && v.length <= 254 && /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i.test(v);
}

export function cleanName(n) {
  return String(n ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, MAX_NAME);
}

export function passwordIssues(pw, email = '') {
  const issues = [];
  const p = typeof pw === 'string' ? pw : '';
  if (p.length < MIN_PASSWORD) issues.push(`Use at least ${MIN_PASSWORD} characters.`);
  if (p.length > MAX_PASSWORD) issues.push(`Use ${MAX_PASSWORD} characters or fewer.`);
  if (COMMON.includes(p.toLowerCase())) issues.push('This password is too common. Try a short phrase instead.');
  const local = normEmail(email).split('@')[0];
  if (local && local.length >= 3 && p.toLowerCase().includes(local)) issues.push('Do not include your email name in the password.');
  return issues;
}

export function strength(pw) {
  const p = String(pw ?? '');
  let pool = 0;
  if (/[a-z]/.test(p)) pool += 26;
  if (/[A-Z]/.test(p)) pool += 26;
  if (/[0-9]/.test(p)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(p)) pool += 33;
  const bits = p.length * Math.log2(pool || 1);
  if (bits >= 80) return { level: 3, label: 'Strong' };
  if (bits >= 60) return { level: 2, label: 'Good' };
  if (bits >= 40) return { level: 1, label: 'Weak' };
  return { level: 0, label: 'Too weak' };
}

export const REPORT_REASONS = [
  'Asked for money before a viewing',
  'Photos do not match the property',
  'Asked to talk outside NestMatch',
  'Listing is discriminatory',
  'Something else',
];

export const RATINGS = ['Very useful', 'Somewhat', 'Not really'];

// Design feedback, so we can see how each target group sees the look and feel (DTI pitch feedback).
export const DESIGN_RATINGS = ['Clear and appealing', 'It is fine', 'Confusing or off-putting'];
const SEG_TYPE = { student: 'Student', graduate: 'Graduate', professional: 'Young professional', relocating: 'Relocating for work' };
const SEG_FROM = { abroad: 'from abroad', uk: 'from elsewhere in the UK', london: 'already in London' };
// A segment is "type/from", e.g. "graduate/abroad". Anything else becomes ''.
export function cleanSegment(s) {
  const [t, f] = String(s ?? '').split('/');
  return t in SEG_TYPE && f in SEG_FROM ? `${t}/${f}` : '';
}
export function segmentLabel(s) {
  const c = cleanSegment(s);
  if (!c) return 'Not given';
  const [t, f] = c.split('/');
  return `${SEG_TYPE[t]}, ${SEG_FROM[f]}`;
}
