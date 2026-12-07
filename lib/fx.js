// Free, keyless public X data through the open-source FxTwitter API (https://docs.fxembed.com).
// Its timeline endpoint sometimes answers 404 for a moment, so every call is retried.

const BASE = process.env.FX_BASE || 'https://api.fxtwitter.com';
const UA = 'possessed-x (+https://github.com)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJSON(path, { tries = 3, timeout = 9000 } = {}) {
  let last = 0;
  for (let i = 0; i < tries; i++) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeout);
    try {
      const r = await fetch(BASE + path, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: ctl.signal });
      last = r.status;
      if (r.status === 200) return { status: 200, json: await r.json() };
      if (r.status === 400 || r.status === 204) return { status: r.status, json: null };
    } catch {
      last = 0;
    } finally {
      clearTimeout(t);
    }
    if (i < tries - 1) await sleep(Math.min(2500, 600 * (i + 1)));
  }
  return { status: last, json: null };
}

export function bigAvatar(url) {
  return url ? url.replace(/_normal(\.\w+)$/, '_400x400$1') : null;
}

export function normUser(u) {
  return {
    handle: u.screen_name,
    name: u.name,
    bio: u.description || '',
    location: u.location || '',
    avatar: bigAvatar(u.avatar_url),
    banner: u.banner_url ? u.banner_url + '/1500x500' : null,
    followers: u.followers ?? 0,
    following: u.following ?? 0,
    posts: u.statuses ?? 0,
    likesGiven: u.likes ?? 0,
    media: u.media_count ?? 0,
    joined: u.joined,
    verified: u.verification?.verified ? u.verification.type || 'blue' : null,
    protected: !!u.protected,
  };
}

export function normPost(s) {
  const author = s.author?.screen_name || null;
  const repostedBy = s.reposted_by?.screen_name || null;
  let replyTo = s.replying_to?.screen_name || null;
  // `text` is what X shows (media links removed); raw_text keeps t.co links.
  const text = repostedBy ? '' : s.text ?? s.raw_text?.text ?? '';
  // A reply whose parent X did not return still starts with the handle it answers.
  if (!replyTo && !repostedBy) {
    const m = /^@(\w{1,15})\b/.exec(text);
    if (m) replyTo = m[1];
  }
  return {
    id: String(s.id),
    ts: Number.isFinite(s.created_timestamp) ? s.created_timestamp * 1000 : Date.parse(s.created_at),
    author,
    repostedBy,
    repostOf: repostedBy ? author : null,
    replyTo,
    quote: !!s.quote,
    text,
    likes: s.likes ?? null,
    reposts: s.reposts ?? null,
    replies: s.replies ?? null,
    views: s.views ?? null,
    media: !!(s.media && ((s.media.all && s.media.all.length) || (s.media.photos && s.media.photos.length) || (s.media.videos && s.media.videos.length))),
  };
}

export async function fxProfile(handle) {
  // FxTwitter sometimes answers 404 for real accounts for a few seconds, so try harder before believing it.
  const r = await getJSON(`/2/profile/${encodeURIComponent(handle)}`, { tries: 6 });
  if (r.status === 200 && r.json?.user) return normUser(r.json.user);
  if (r.status === 404) return null;
  throw new Error('profile_unavailable');
}

export async function fxAbout(handle) {
  const r = await getJSON(`/2/profile/${encodeURIComponent(handle)}/about`, { tries: 2 });
  const a = r.json?.about_account;
  if (!a) return null;
  return {
    basedIn: a.based_in || null,
    // false when X itself marks the "based in" location as possibly inaccurate
    locationAccurate: typeof a.location_accurate === 'boolean' ? a.location_accurate : null,
    // where the account was created from, as X records it (e.g. "Web", "United States App Store")
    createdFrom: a.source || null,
    nameChanges: a.username_changes?.count ?? null,
    lastNameChange: a.username_changes?.last_changed_at || null,
  };
}

// Reads up to `pages` pages (about 20 items each, replies included) of the timeline.
export async function fxTimeline(handle, pages = 10) {
  const out = [];
  let cursor = null;
  let error = false, partial = false;
  for (let i = 0; i < pages; i++) {
    const q = `/2/profile/${encodeURIComponent(handle)}/statuses?count=20&with_replies=1` + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '');
    const r = await getJSON(q, { tries: i === 0 ? 5 : 4 });
    if (r.status !== 200 || !r.json?.results?.length) {
      if (i === 0) error = true;
      // a later page failed (not just ran out): the sample is shorter than it should be
      else if (r.status !== 200) partial = true;
      break;
    }
    for (const s of r.json.results) {
      if (s.type === 'status') out.push(normPost(s));
      else if (s.type === 'thread' && Array.isArray(s.statuses)) out.push(...s.statuses.map(normPost));
    }
    const next = r.json.cursor?.bottom;
    if (!next || next === cursor) break;
    cursor = next;
  }
  return { posts: out, error, partial };
}
