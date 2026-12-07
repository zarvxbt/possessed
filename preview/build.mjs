// Builds preview.html: the real page with one recorded real dossier inside, for viewing where the API can't be called.
// Lifetime facts are recomputed with the same code the live API uses, so the preview never drifts from it.
import fs from 'node:fs';
import { buildDossier, diagnose } from '../lib/compute.js';

const [,, snapPath, out, aboutExtraJSON] = process.argv;
const d = JSON.parse(fs.readFileSync(snapPath, 'utf8'));
if (aboutExtraJSON) Object.assign(d.about, JSON.parse(aboutExtraJSON));

const u = d.user;
const fresh = buildDossier(
  { handle: u.handle, name: u.name, bio: u.bio, location: u.location, avatar: u.avatar, banner: u.banner, followers: u.followers, following: u.following, posts: u.posts, likesGiven: u.likesGiven, media: u.media, joined: u.joined, verified: u.verified, protected: u.protected },
  d.about, [], {}
);
d.lifetime = fresh.lifetime;
d.about = fresh.about;

if (d.sample) {
  if (d.sample.top) d.sample.top.text = d.sample.top.text.replace(/\s*https:\/\/t\.co\/\w+$/, ''); // same as X's displayed text
  // streak from the recorded timestamps (same rule as lib/compute.js)
  const DAY = 86400000;
  const days = [...new Set(d.sample.times.map((t) => Math.floor(t / DAY)))].sort((a, b) => a - b);
  let best = { days: 1, end: days[0] }, run = 1;
  for (let i = 1; i < days.length; i++) { run = days[i] === days[i - 1] + 1 ? run + 1 : 1; if (run > best.days) best = { days: run, end: days[i] }; }
  d.sample.streak = best.days > 1 ? { days: best.days, from: new Date((best.end - best.days + 1) * DAY).toISOString(), to: new Date(best.end * DAY).toISOString() } : null;
  d.sample.totalViews ??= null;
}
d.possession = diagnose(d);

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  .replace('<script>\n{', `<script>window.__SNAPSHOT__=${JSON.stringify(d).replace(/</g, '\\u003c')};</script>\n<script>\n{`);
fs.writeFileSync(out, html);
console.log('possession:', d.possession.title, '| lifetime:', JSON.stringify(d.lifetime), '| about:', JSON.stringify(d.about));
