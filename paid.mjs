// Server operators only. Never match on email, which can change or be reused.
import {DatabaseSync} from 'node:sqlite';
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
const [action, id, ...extra] = process.argv.slice(2);
const file = resolve(process.env.DATA || './data', 'gloss.db');
if (!existsSync(file)) throw Error('No Gloss database here. Check DATA.');
const db = new DatabaseSync(file, {timeout: 5000});
try {
  if (action === 'list' && id === undefined) {
    console.table(db.prepare("SELECT id, email, paid.user IS NOT NULL AS paid FROM users LEFT JOIN paid ON paid.user = users.id WHERE id != 'owner'").all());
  } else {
    if (!['grant', 'revoke'].includes(action) || !id || extra.length)
      throw Error('Use list, grant ACCOUNT_ID or revoke ACCOUNT_ID');
    db.exec('BEGIN IMMEDIATE');
    if (!db.prepare("SELECT 1 FROM users WHERE id = ? AND id != 'owner'").get(id))
      throw Error('Expected an existing non-owner account ID');
    db.prepare(action === 'grant' ? 'INSERT OR IGNORE INTO paid(user) VALUES (?)' : 'DELETE FROM paid WHERE user = ?').run(id);
    db.exec('COMMIT');
    console.log(action === 'grant' ? 'AI enabled' : 'AI disabled');
  }
} finally { db.close(); }
