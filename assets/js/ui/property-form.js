// Admin "Add a property" form: fields, live preview through the real matching engine, photo resizing.
import { AREAS, KIND, ENERGY, COUNCIL_BAND, PRIORITIES, MONTHS, PHOTO } from '../data/listings.js';
import { PHOTO_CHOICES, SCHEMES, cleanProperty, toListing } from '../core/property.js';
import { evaluate, SAMPLE_PROFILE, DEFAULT_WEIGHTS } from '../core/engine.js';
import { esc, gbp } from './dom.js';

export const EMPTY = {
  title: '', area: 'Shoreditch', kind: 'studio', rent: '', avail: 0, landlord: '', verified: true, blurb: '',
  bills: false, furnished: true, pets: false, stepFree: false, ownBath: true, tags: [],
  epc: 'C', band: 'B', scheme: 'DPS', holdingWeeks: 1, payBeforeViewing: false, offPlatform: false, photo: 'studio', crop: '50% 50%',
};

const opt = (obj, cur) => Object.entries(obj).map(([k, v]) => `<option value="${esc(k)}"${String(k) === String(cur) ? ' selected' : ''}>${esc(v)}</option>`).join('');
const keys = (obj) => Object.fromEntries(Object.keys(obj).map((k) => [k, k]));
const check = (name, label, on) => `<label class="pf-check"><input type="checkbox" name="${name}"${on ? ' checked' : ''}><span>${label}</span></label>`;
const err = (name) => `<p class="error pf-err" data-err="${name}" hidden></p>`;

export function formHTML(p, editingId) {
  const photos = Object.entries(PHOTO_CHOICES).map(([k, label]) => `
    <label class="pf-photo"><input type="radio" name="photo" value="${k}"${p.photo === k ? ' checked' : ''}><img src="${esc(PHOTO[k])}" alt="" width="1600" height="893" loading="lazy"><span>${esc(label)}</span></label>`).join('');
  return `<form class="pf" id="pf" novalidate data-editing="${esc(editingId || '')}">
    <div class="pf-fields">
      <fieldset><legend>The home</legend>
        <label class="field"><span>Title</span><input type="text" name="title" maxlength="80" value="${esc(p.title)}" placeholder="e.g. Bright studio near Old Street" required>${err('title')}</label>
        <div class="pf-grid">
          <label class="field"><span>Area</span><select name="area">${opt(keys(AREAS), p.area)}</select>${err('area')}</label>
          <label class="field"><span>Type</span><select name="kind">${opt(KIND, p.kind)}</select>${err('kind')}</label>
          <label class="field"><span>Monthly rent (£)</span><input type="number" name="rent" min="300" max="10000" step="10" inputmode="numeric" value="${esc(p.rent)}" placeholder="1500" required>${err('rent')}</label>
          <label class="field"><span>Available from</span><select name="avail">${opt(Object.fromEntries(MONTHS.map((m, i) => [i, m])), p.avail)}</select>${err('avail')}</label>
        </div>
        <label class="field"><span>Description <em>shown on the card</em></span><textarea name="blurb" maxlength="240" rows="3" placeholder="What makes it a good home, in a sentence or two.">${esc(p.blurb)}</textarea>${err('blurb')}</label>
      </fieldset>
      <fieldset><legend>Photo</legend>
        <div class="pf-photos">${photos}
          <label class="pf-photo pf-upload"><input type="radio" name="photo" value="upload"${p.photo === 'upload' ? ' checked' : ''}><span class="pf-up-img" id="pf-up-img">${p.photo === 'upload' && p.img ? `<img src="${esc(p.img)}" alt="" width="1600" height="893">` : '<b>+</b>'}</span><span>Upload your own</span></label>
        </div>
        <input type="file" id="pf-file" accept="image/jpeg,image/png,image/webp" class="sr-only" tabindex="-1">
        <p class="hint">Uploads are resized in your browser to 1600 px wide before sending (JPEG, PNG or WebP).</p>${err('photo')}
      </fieldset>
      <fieldset><legend>Features</legend>
        <div class="pf-checks">${check('bills', 'Bills included', p.bills)}${check('furnished', 'Furnished', p.furnished)}${check('pets', 'Pets allowed', p.pets)}${check('stepFree', 'Step-free access', p.stepFree)}${check('ownBath', 'Own bathroom', p.ownBath)}</div>
        <p class="hint">Nearby or included (used for lifestyle matching)</p>
        <div class="pf-checks">${Object.entries(PRIORITIES).map(([k, v]) => `<label class="pf-check"><input type="checkbox" name="tags" value="${k}"${p.tags.includes(k) ? ' checked' : ''}><span>${esc(v)}</span></label>`).join('')}</div>
      </fieldset>
      <fieldset><legend>Running costs</legend>
        <div class="pf-grid">
          <label class="field"><span>EPC rating</span><select name="epc">${opt(keys(ENERGY), p.epc)}</select>${err('epc')}</label>
          <label class="field"><span>Council tax band</span><select name="band">${opt(keys(COUNCIL_BAND), p.band)}</select>${err('band')}</label>
        </div>
      </fieldset>
      <fieldset><legend>Landlord and deposit</legend>
        <div class="pf-grid">
          <label class="field"><span>Landlord or agent</span><input type="text" name="landlord" maxlength="60" value="${esc(p.landlord)}" placeholder="e.g. Old Street Lettings">${err('landlord')}</label>
          <label class="field"><span>Deposit scheme</span><select name="scheme">${opt({ ...Object.fromEntries(SCHEMES.map((s) => [s, s])), '': 'None named' }, p.scheme || '')}</select></label>
          <label class="field"><span>Holding deposit (weeks of rent)</span><input type="number" name="holdingWeeks" min="0" max="6" step="1" value="${esc(p.holdingWeeks)}">${err('holdingWeeks')}</label>
        </div>
        <div class="pf-checks">${check('verified', 'Landlord identity verified', p.verified)}</div>
        <details class="pf-scam"><summary>Scam signals (to demo the trust checks)</summary>
          <div class="pf-checks">${check('payBeforeViewing', 'Asks for payment before a viewing', p.payBeforeViewing)}${check('offPlatform', 'Asks to talk off the platform', p.offPlatform)}</div>
        </details>
      </fieldset>
    </div>
    <aside class="pf-side">
      <div class="pf-preview" id="pf-preview" aria-live="polite"></div>
      <div class="pf-actions">
        <button class="btn btn-primary" type="submit" id="pf-save">${editingId ? 'Save changes' : 'Add property'}</button>
        <button class="btn btn-ghost" type="button" data-act="pf-cancel">Cancel</button>
      </div>
    </aside>
  </form>`;
}

// Read the form into a plain property object (same shape cleanProperty expects).
export function readForm(form) {
  const f = new FormData(form);
  const out = {};
  for (const k of ['title', 'area', 'kind', 'rent', 'avail', 'landlord', 'blurb', 'epc', 'band', 'scheme', 'holdingWeeks', 'photo']) out[k] = f.get(k) ?? '';
  for (const k of ['bills', 'furnished', 'pets', 'stepFree', 'ownBath', 'verified', 'payBeforeViewing', 'offPlatform']) out[k] = f.get(k) === 'on';
  out.tags = f.getAll('tags');
  out.crop = '50% 50%';
  return out;
}

// Preview: what the sample renter (London graduate, £1,900 budget) would see for this home.
export function previewHTML(p, uploadSrc) {
  const { value, ok } = cleanProperty(p);
  const l = ok ? toListing({ ...value, id: 'nm-999', v: 0 }) : null;
  const img = p.photo === 'upload' ? uploadSrc : PHOTO[p.photo];
  if (!l) {
    return `<div class="pf-card"><div class="pf-card-img">${img ? `<img src="${esc(img)}" alt="" width="1600" height="893">` : ''}</div>
      <div class="pf-card-body"><p class="small muted">Preview</p><h3>${esc(p.title || 'Your new home')}</h3><p class="small muted">Fill in the required fields to see its score, all-in cost and trust checks.</p></div></div>`;
  }
  const r = evaluate(l, SAMPLE_PROFILE, DEFAULT_WEIGHTS);
  const level = r.t.level === 'low' ? ['pill-good', 'Trust checks passed'] : r.t.level === 'medium' ? ['pill-warn', 'Things to check'] : ['pill-bad', 'Held back: scam signs'];
  return `<div class="pf-card"><div class="pf-card-img">${img ? `<img src="${esc(img)}" alt="" width="1600" height="893">` : ''}<span class="pf-score num">${r.score}</span></div>
    <div class="pf-card-body">
      <p class="small muted">Preview for the sample renter</p>
      <h3>${esc(l.title)}</h3>
      <p class="small muted">${esc(l.area)} · zone ${AREAS[l.area].zone} · ${esc(KIND[l.kind])}</p>
      <p class="pf-total"><b class="num">${gbp(r.c.total)}</b> a month all-in <span class="small muted">(${gbp(l.rent)} rent)</span></p>
      <span class="pill ${level[0]}">${level[1]}</span>
      ${r.t.flags.length ? `<ul class="pf-flags">${r.t.flags.map((f) => `<li>${esc(f.text)}</li>`).join('')}</ul>` : ''}
    </div></div>`;
}

// Resize an image file in the browser and return a JPEG data: URL under ~680 KB.
export async function shrinkPhoto(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Use a JPEG, PNG or WebP photo.');
  if (file.size > 25 * 1024 * 1024) throw new Error('That photo is over 25 MB. Choose a smaller one.');
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / bmp.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  for (const q of [0.85, 0.75, 0.62, 0.5]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length * 0.75 < 680 * 1024) return url;
  }
  throw new Error('That photo is too detailed to send. Try a smaller one.');
}
