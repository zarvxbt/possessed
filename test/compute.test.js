// Checks every number the film shows against hand-counted fixtures, and runs the API
// handler end to end against a fake FxTwitter that fails now and then, like the real one.
import assert from 'node:assert/strict';
import { buildDossier, topWords } from '../lib/compute.js';
import { normPost, normUser } from '../lib/fx.js';

const H = 1000 * 3600, D = 24 * H;
const T0 = Date.UTC(2026, 10, 1, 21, 0, 0); // 1 Nov 2026 21:00 UTC
const st = (o) => ({ type: 'status', id: o.id, created_timestamp: (T0 + o.at) / 1000, text: o.text ?? '', likes: o.likes ?? 0, reposts: 0, replies: 0, views: o.views ?? 100, author: { screen_name: o.by ?? 'ghosty' }, ...(o.rb ? { reposted_by: { screen_name: o.rb } } : {}), ...(o.re ? { replying_to: { screen_name: o.re } } : {}), ...(o.q ? { quote: {} } : {}) });

const raw = [
  st({ id: '1', at: 0, text: 'midnight posting again https://t.co/x', likes: 50 }),
  st({ id: '2', at: 1 * H, text: 'posting posting', likes: 900 }),           // top post
  st({ id: '3', at: 2 * H, text: '@alice agreed', re: 'alice' }),
  st({ id: '4', at: 3 * H, text: '@alice again', re: 'alice' }),
  st({ id: '5', at: 4 * H, text: '@bob hello' }),                             // reply with no replying_to
  st({ id: '6', at: 5 * H, text: 'part two', re: 'ghosty', likes: 10 }),     // thread
  st({ id: '7', at: 6 * H, by: 'carol', rb: 'ghosty', likes: 99999 }),       // repost (not its own likes)
  st({ id: '8', at: 7 * H, by: 'carol', text: 'someone else in the thread', likes: 77777 }), // not ours
  st({ id: '2', at: 1 * H, text: 'posting posting', likes: 900 }),           // duplicate
  st({ id: '9', at: 9 * D, text: 'back after silence', q: true, likes: 5 }),
];
const posts = raw.map(normPost);
const user = normUser({ screen_name: 'ghosty', name: 'Ghosty', description: 'boo', followers: 1000, following: 10, statuses: 3650, likes: 5, media_count: 2, joined: new Date(Date.now() - 3650 * D).toUTCString(), verification: { verified: false } });

assert.equal(posts[4].replyTo, 'bob', 'leading @handle is treated as a reply');
assert.equal(posts[6].repostOf, 'carol');
assert.equal(user.avatar, null);

const d = buildDossier(user, { basedIn: 'India', nameChanges: 1, lastNameChange: '2024-01-01T00:00:00Z' }, posts, { source: 'test' });
const s = d.sample;
assert.equal(s.n, 8, 'own posts + its repost, duplicates and other authors removed');
assert.deepEqual(s.mix, { originals: 2 + 1, replies: 3, threads: 1, reposts: 1, quotes: 1 });
assert.equal(s.top.id, '2', 'top post ignores reposts and other people');
assert.equal(s.top.likes, 900);
assert.deepEqual(s.victims, [{ handle: 'alice', times: 2 }, { handle: 'bob', times: 1 }]);
assert.deepEqual(s.echoes, [{ handle: 'carol', times: 1 }]);
assert.equal(s.silence.days, round1((9 * D - 6 * H) / D));
assert.equal(d.lifetime.ageDays, 3650);
assert.equal(d.lifetime.postsPerDay, 1);
assert.equal(d.lifetime.followRatio, 100);
assert.equal(s.times.length, 8);
assert.equal(d.about.basedIn, 'India');
assert.deepEqual(topWords(['posting posting the midnight', 'Posting!']).slice(0, 2), [{ word: 'posting', times: 3 }, { word: 'midnight', times: 1 }]);
assert.equal(d.possession.id, 'preacher', `got ${d.possession.id}`); // avg likes 961/8... see below
function round1(x) { return Math.round(x * 10) / 10; }

// possession rules
const mk = (n, f) => Array.from({ length: n }, (_, i) => normPost(st({ id: 'p' + i, at: i * H, ...f(i) })));
assert.equal(buildDossier(user, null, mk(40, () => ({})), {}).possession.id, 'poltergeist', '40 in 39 h');
assert.equal(buildDossier(user, null, mk(10, (i) => ({ at: i * 2 * D, re: 'x' + i, text: '@x' + i + ' hi' })), {}).possession.id, 'whisperer');
assert.equal(buildDossier(user, null, mk(10, (i) => ({ at: i * 2 * D, re: 'x', text: '@x hi' })), {}).possession.id, 'superfan', 'all replies to one account');
assert.equal(buildDossier(user, null, mk(10, (i) => ({ at: i * 2 * D, by: 'z', rb: 'ghosty' })), {}).possession.id, 'echo');
assert.equal(buildDossier(user, null, mk(10, (i) => ({ at: i * 10 * D, likes: 0 })), {}).possession.id, 'ghost');
assert.equal(buildDossier(user, null, mk(10, (i) => ({ at: i * 2 * D, likes: 1 })), {}).possession.id, 'haunted');
assert.equal(buildDossier(user, null, mk(3, () => ({})), {}).possession.id, 'sleeper');
assert.equal(buildDossier({ ...user, protected: true }, null, [], {}).possession.id, 'sealed');
assert.equal(buildDossier(user, null, [], { timelineError: true }).notes.includes('timeline_unavailable'), true);

// API handler end to end with a flaky fake FxTwitter
let calls = 0;
globalThis.fetch = async (url) => {
  calls++;
  const u = new URL(url);
  const json = (o, status = 200) => ({ status, ok: status === 200, json: async () => o });
  if (calls % 4 === 0) return json({ code: 404 }, 404); // transient failures
  if (u.pathname === '/2/profile/ghosty') return json({ user: { screen_name: 'ghosty', name: 'Ghosty', followers: 1000, following: 10, statuses: 3650, likes: 5, media_count: 2, joined: 'Tue Feb 20 14:35:54 +0000 2007', avatar_url: 'https://pbs.twimg.com/profile_images/1/a_normal.jpg' } });
  if (u.pathname === '/2/profile/ghosty/about') return json({ about_account: { based_in: 'India', username_changes: { count: 0, last_changed_at: null } } });
  if (u.pathname === '/2/profile/ghosty/statuses') return json({ results: raw.slice(0, 5), cursor: { bottom: u.searchParams.get('cursor') ? null : 'c1' } });
  return json({ code: 404 }, 404);
};
const { default: handler } = await import('../api/dossier.js');
const res = { h: {}, code: 0, body: '', setHeader(k, v) { this.h[k] = v; }, status(c) { this.code = c; return this; }, send(b) { this.body = b; } };
await handler({ query: { u: '@ghosty' } }, res);
assert.equal(res.code, 200, res.body);
const out = JSON.parse(res.body);
assert.equal(out.user.avatar, 'https://pbs.twimg.com/profile_images/1/a_400x400.jpg');
assert.equal(out.user.joined, '2007-02-20T14:35:54.000Z');
assert.equal(out.sample.n, 5);
assert.equal(out.about.basedIn, 'India');
const bad = { ...res, h: {} }; await handler({ query: { u: 'no spaces!' } }, bad); assert.equal(bad.code, 400);
console.log('all checks passed', { possession: d.possession, calls });

// new facts
{
  const joinedElon = normUser({ screen_name: 'e', name: 'e', followers: 10, following: 1, statuses: 10, likes: 20, joined: 'Tue Jun 02 20:12:29 +0000 2009' });
  const de = buildDossier(joinedElon, { basedIn: 'India', locationAccurate: false, createdFrom: 'Web', nameChanges: 16 }, [], {});
  assert.equal(de.lifetime.vsElonDays, 0);
  assert.equal(de.lifetime.twitterAgeAtBirthDays, 1168, 'Mar 21 2006 -> Jun 2 2009');
  assert.equal(de.lifetime.likesPerPost, 2);
  assert.equal(de.about.locationAccurate, false);
  assert.equal(de.about.createdFrom, 'Web');
  assert.ok(de.lifetime.nextBirthdayDays >= 0 && de.lifetime.nextBirthdayDays <= 366);
  // streak: posts on 3 consecutive UTC days then a gap
  const sp = [0, 1, 2, 5].map((dd, i) => normPost(st({ id: 's' + i, at: dd * D })));
  const ds = buildDossier(user, null, sp, {});
  assert.equal(ds.sample.streak.days, 3);
  assert.equal(ds.sample.totalViews, 400);
  console.log('new facts ok');
}
