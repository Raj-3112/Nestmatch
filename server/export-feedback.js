// Prints all tester feedback as a table, for Section E of the evidence portfolio.
//   npm run export-feedback
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { segmentLabel } from '../assets/js/core/validation.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const db = openDb(process.env.DB_FILE || join(root, 'data', 'nestmatch.db'));
const rows = db.prepare('SELECT f.id, f.rating, f.comment, f.design, f.segment, f.created_at, CASE WHEN f.user_id IS NULL THEN \'guest\' ELSE \'account\' END AS who FROM feedback f ORDER BY f.id').all();
if (!rows.length) console.log('No feedback yet.');
for (const r of rows) console.log(`#${r.id}  ${new Date(r.created_at).toLocaleString('en-GB')}  [${r.who}]  ${r.rating}${r.design ? `  | design: ${r.design}` : ''}  | ${segmentLabel(r.segment)}${r.comment ? `\n    ${r.comment}` : ''}`);
const reports = db.prepare('SELECT listing_id, reason, COUNT(*) n FROM reports GROUP BY listing_id, reason ORDER BY n DESC').all();
if (reports.length) {
  console.log('\nListing reports:');
  for (const r of reports) console.log(`  ${r.listing_id}  ${r.reason}  x${r.n}`);
}
db.close();
