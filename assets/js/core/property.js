// Properties added by an admin. Shared by the browser and the server so both apply the same rules.
// Added properties live in the database and are merged into LISTINGS (the same array every page,
// the matching engine and NestBot already read), so they are ranked, mapped and scam-checked like
// the built-in homes.

import { LISTINGS, LISTING_DEFAULTS, PHOTO, AREAS, KIND, ENERGY, COUNCIL_BAND, PRIORITIES, MONTHS } from '../data/listings.js';

export const PHOTO_CHOICES = {
  studio: 'Studio flat',
  period: 'Period conversion',
  newbuild: 'New-build flat',
  room: 'Room, shared bathroom',
  brixtonRoom: 'Room with ensuite',
};
export const SCHEMES = ['DPS', 'TDS', 'mydeposits'];
export const FIRST_CUSTOM = 201;
export const MAX_PHOTO_BYTES = 700 * 1024;
const CROPS = ['50% 50%', '20% 50%', '80% 50%', '50% 20%', '50% 80%'];

const text = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const bool = (v) => v === true || v === 'true' || v === 'on' || v === 1;
const int = (v) => (typeof v === 'number' ? v : /^\s*-?\d+\s*$/.test(String(v ?? '')) ? Number(v) : NaN);

// Validate a property from the admin form. Returns { ok, value, errors } where errors maps field -> message.
export function cleanProperty(input = {}) {
  const errors = {};
  const v = {};
  v.title = text(input.title, 80);
  if (v.title.length < 5) errors.title = 'Give the home a title of at least 5 characters.';
  v.area = AREAS[input.area] ? input.area : '';
  if (!v.area) errors.area = 'Choose an area.';
  v.kind = KIND[input.kind] ? input.kind : '';
  if (!v.kind) errors.kind = 'Choose the type of home.';
  v.rent = int(input.rent);
  if (!Number.isInteger(v.rent) || v.rent < 300 || v.rent > 10000) errors.rent = 'Monthly rent must be a whole number from £300 to £10,000.';
  v.epc = ENERGY[input.epc] ? input.epc : '';
  if (!v.epc) errors.epc = 'Choose the EPC rating.';
  v.band = COUNCIL_BAND[input.band] ? input.band : '';
  if (!v.band) errors.band = 'Choose the council tax band.';
  v.avail = int(input.avail);
  if (!Number.isInteger(v.avail) || v.avail < 0 || v.avail >= MONTHS.length) errors.avail = 'Choose when it is available.';
  v.landlord = text(input.landlord, 60);
  if (v.landlord.length < 2) errors.landlord = 'Name the landlord or agent.';
  v.blurb = text(input.blurb, 240);
  if (v.blurb.length < 10) errors.blurb = 'Describe the home in at least 10 characters.';
  v.scheme = SCHEMES.includes(input.scheme) ? input.scheme : null;
  v.holdingWeeks = int(input.holdingWeeks);
  if (!Number.isInteger(v.holdingWeeks) || v.holdingWeeks < 0 || v.holdingWeeks > 6) errors.holdingWeeks = 'Holding deposit must be 0 to 6 weeks of rent.';
  for (const k of ['bills', 'furnished', 'pets', 'stepFree', 'ownBath', 'verified', 'payBeforeViewing', 'offPlatform']) v[k] = bool(input[k]);
  v.tags = Array.isArray(input.tags) ? [...new Set(input.tags.filter((t) => PRIORITIES[t]))].slice(0, 8) : [];
  v.photo = PHOTO_CHOICES[input.photo] || input.photo === 'upload' ? input.photo : 'studio';
  v.crop = CROPS.includes(input.crop) ? input.crop : '50% 50%';
  return { ok: Object.keys(errors).length === 0, value: v, errors };
}

// A stored property ({ id, v: updatedAt, ...cleanProperty value }) -> a full listing object.
export function toListing(p) {
  if (!p || typeof p.id !== 'string' || !/^nm-\d{3}$/.test(p.id)) return null;
  const { value, ok } = cleanProperty(p);
  if (!ok) return null;
  const img = value.photo === 'upload' ? `/api/photos/${p.id}?v=${Number(p.v) || 0}` : PHOTO[value.photo];
  return { ...LISTING_DEFAULTS, ...value, id: p.id, img, flip: false, reports: 0, policyBlock: null, custom: true };
}

// Replace every admin-added listing in LISTINGS with this set. Built-in homes are never touched;
// removed-by-policy listings stay at the end.
export function setCustomListings(list = []) {
  for (let i = LISTINGS.length - 1; i >= 0; i -= 1) if (LISTINGS[i].custom) LISTINGS.splice(i, 1);
  const built = (Array.isArray(list) ? list : []).map(toListing).filter(Boolean);
  const at = LISTINGS.findIndex((l) => l.policyBlock);
  LISTINGS.splice(at < 0 ? LISTINGS.length : at, 0, ...built);
  return built.length;
}

// Uploaded photo: a data: URL of a JPEG, PNG or WebP, checked by its magic bytes, under MAX_PHOTO_BYTES.
export function parsePhoto(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) return null;
  const bytes = Buffer.from(m[2], 'base64');
  if (!bytes.length || bytes.length > MAX_PHOTO_BYTES) return null;
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const webp = bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP';
  const type = jpeg ? 'image/jpeg' : png ? 'image/png' : webp ? 'image/webp' : null;
  return type && type === m[1] ? { type, bytes } : null;
}
