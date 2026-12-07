// Builds a preview snapshot from a raw capture of real FxTwitter data (preview/raw-*.json).
import { readFileSync, writeFileSync } from 'node:fs';
import { normUser } from '../lib/fx.js';
import { buildDossier } from '../lib/compute.js';
const [,, src, out, avatarFile] = process.argv;
const R = JSON.parse(readFileSync(src, 'utf8'));
const user = normUser(R.user);
user.avatar = null;
const avatarData = avatarFile ? readFileSync(avatarFile, 'utf8').trim() : null;
const a = R.about;
const about = { basedIn: null, locationAccurate: a.location_accurate, createdFrom: a.source, nameChanges: a.username_changes.count, lastNameChange: a.username_changes.last_changed_at };
const posts = R.rows.map(([id, ts, repostOf, replyTo, quote, text, likes, views, media]) => ({
  id, ts: ts * 1000, author: repostOf || user.handle, repostedBy: repostOf ? user.handle : null, repostOf: repostOf || null,
  replyTo: replyTo || (/^@(\w{1,15})\b/.exec(text)?.[1] ?? null), quote: !!quote, text, likes, reposts: null, replies: null, views, media: !!media,
}));
const d = buildDossier(user, about, posts, { source: 'fxtwitter' });
// the capture cut long texts; put back each post's real length (minus leading @handles)
const lens = new Map(R.rows.map((r) => [r[1] * 1000, r[9] - ((/^(@\w+\s*)+/.exec(r[5]) || [''])[0].length)]));
for (const p of d.sample.posts) p[5] = Math.max(p[5], lens.get(p[0]) ?? 0);
// the preview window cannot load images from X, so the real profile picture travels inside the snapshot
if (avatarData) { d.user.avatar = 'embedded'; d.user.avatarData = avatarData; }
writeFileSync(out, JSON.stringify(d));
console.log(d.possession.title, d.sample.n, d.sample.posts.length, JSON.stringify(d.sample.text));
