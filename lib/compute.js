// Turns raw public X data into the "dossier" the film is built from.
// Every number here is computed from data X returned. Nothing is guessed or invented.
// Lifetime numbers come from the profile. Behaviour numbers come from the posts we
// could read, and the dossier always says which posts those were (sample.from/to/n).

const DAY = 86400000;

const STOP = new Set(`a about above after again against all am an and any are aren't as at be because been before being below between both but by can can't cannot could couldn't did didn't do does doesn't doing don't down during each few for from further had hadn't has hasn't have haven't having he he'd he'll he's her here here's hers herself him himself his how how's i i'd i'll i'm i've if in into is isn't it it's its itself let's me more most mustn't my myself no nor not of off on once only or other ought our ours ourselves out over own same shan't she she'd she'll she's should shouldn't so some such than that that's the their theirs them themselves then there there's these they they'd they'll they're they've this those through to too under until up very was wasn't we we'd we'll we're we've were weren't what what's when when's where where's which while who who's whom why why's with won't would wouldn't you you'd you'll you're you've your yours yourself yourselves
just like get got now one also will really much even still dont im ive youre thats cant wont didnt doesnt isnt arent wasnt lol lmao yes yeah yea ok okay gonna wanna gotta via amp new see know make going go day time way back good people thing things want need think say said today
every already its thats dont gonna lets got also hai hain ka ki ke ko se me mein bhi nahi nhi kya ye yeh wo woh to aur h ho hoga tha thi the jo koi kuch sab ek bhai bro hi na kar karo raha rahi rhe ab phir par pe`.split(/\s+/));

const round = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;

// Fixed public reference points
const TWITTER_FIRST_POST = Date.UTC(2006, 2, 21, 20, 50, 14); // @jack's first post, 21 Mar 2006
const ELON_JOINED = Date.UTC(2009, 5, 2, 20, 12, 29);         // @elonmusk joined, 2 Jun 2009 (X profile record)

function count(list) {
  const m = new Map();
  for (const k of list) m.set(k, (m.get(k) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
}

export function topWords(texts, n = 5) {
  const words = [];
  for (const t of texts) {
    const clean = t
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/[@#$][\w]+/g, ' ')
      .toLowerCase()
      .replace(/[’']/g, "'")
      .replace(/[^\p{L}\p{N}' ]+/gu, ' ');
    for (const w of clean.split(/\s+/)) {
      const x = w.replace(/^'+|'+$/g, '');
      if (x.length < 3 || STOP.has(x) || /^\d+$/.test(x)) continue;
      words.push(x);
    }
  }
  return count(words).slice(0, n).map(([word, times]) => ({ word, times }));
}

/**
 * @param {object} user   profile (normalised, see fx.js)
 * @param {object|null} about  "about this account" data or null
 * @param {Array} posts   normalised timeline items: {id, ts(ms), author, repostOf, replyTo, quote, text, likes, reposts, replies, views}
 * @param {object} meta   {source, timelineError}
 */
export function buildDossier(user, about, posts, meta = {}) {
  const now = Date.now();
  const handle = user.handle;
  const lc = handle.toLowerCase();
  const joined = Date.parse(user.joined);
  const ageDays = Math.max(1, Math.floor((now - joined) / DAY));

  const d = {
    v: 1,
    generatedAt: new Date(now).toISOString(),
    source: meta.source || 'fxtwitter',
    user: {
      handle,
      name: user.name,
      bio: user.bio || '',
      location: user.location || '',
      avatar: user.avatar || null,
      banner: user.banner || null,
      followers: user.followers,
      following: user.following,
      posts: user.posts,
      likesGiven: user.likesGiven,
      media: user.media,
      joined: new Date(joined).toISOString(),
      verified: user.verified || null,
      protected: !!user.protected,
      url: `https://x.com/${handle}`,
    },
    about: about
      ? {
          basedIn: about.basedIn || null,
          locationAccurate: about.locationAccurate ?? null,
          createdFrom: about.createdFrom || null,
          nameChanges: about.nameChanges ?? null,
          lastNameChange: about.lastNameChange || null,
        }
      : null,
    lifetime: {
      ageDays,
      postsPerDay: round(user.posts / ageDays, 2),
      followRatio: user.following ? round(user.followers / user.following, 2) : null,
      followersPerDay: round(user.followers / ageDays, 1),
      likesPerPost: user.posts ? round(user.likesGiven / user.posts, 2) : null,
      twitterAgeAtBirthDays: Math.floor((joined - TWITTER_FIRST_POST) / DAY),
      vsElonDays: Math.round((joined - ELON_JOINED) / DAY), // negative = it joined before Elon
      nextBirthdayDays: nextBirthday(joined, now),
    },
    sample: null,
    possession: null,
    notes: [],
  };

  // Only items the account itself did: its own posts, and its reposts.
  const seen = new Set();
  const acts = [];
  for (const p of posts || []) {
    if (!p || seen.has(p.id) || !Number.isFinite(p.ts)) continue;
    const mine = p.repostOf ? p.repostedBy?.toLowerCase() === lc : p.author?.toLowerCase() === lc;
    if (!mine) continue;
    seen.add(p.id);
    acts.push(p);
  }
  acts.sort((a, b) => a.ts - b.ts);
  // a pinned post or one very old item can sit far behind the rest of the timeline.
  // leave it out, so it doesn't stretch the posting rate or invent a long silence.
  while (acts.length > 5) {
    const gap = acts[1].ts - acts[0].ts, rest = acts[acts.length - 1].ts - acts[1].ts;
    if (gap > 14 * DAY && gap > rest) acts.shift(); else break;
  }

  if (user.protected) d.notes.push('protected');
  if (meta.timelineError) d.notes.push('timeline_unavailable');

  if (acts.length) {
    const own = acts.filter((p) => !p.repostOf);
    const reposts = acts.filter((p) => p.repostOf);
    const replies = own.filter((p) => p.replyTo && p.replyTo.toLowerCase() !== lc);
    const threads = own.filter((p) => p.replyTo && p.replyTo.toLowerCase() === lc);
    const originals = own.filter((p) => !p.replyTo);
    const from = acts[0].ts;
    const to = acts[acts.length - 1].ts;
    const spanDays = Math.max(1, (to - from) / DAY);

    // longest gap between two consecutive things it did
    let gap = { days: 0, from: null, to: null };
    for (let i = 1; i < acts.length; i++) {
      const g = acts[i].ts - acts[i - 1].ts;
      if (g / DAY > gap.days) gap = { days: g / DAY, from: acts[i - 1].ts, to: acts[i].ts };
    }

    const ranked = [...originals, ...threads].filter((p) => Number.isFinite(p.likes));
    ranked.sort((a, b) => b.likes - a.likes || (b.views || 0) - (a.views || 0));
    const top = ranked[0] || null;

    const withViews = own.filter((p) => Number.isFinite(p.views));

    // longest run of consecutive calendar days (UTC) with at least one post
    const days = [...new Set(acts.map((p) => Math.floor(p.ts / DAY)))].sort((a, b) => a - b);
    let streak = { days: days.length ? 1 : 0, end: days[0] }, run = 1;
    for (let i = 1; i < days.length; i++) {
      run = days[i] === days[i - 1] + 1 ? run + 1 : 1;
      if (run > streak.days) streak = { days: run, end: days[i] };
    }
    const avg = (arr, k) => (arr.length ? arr.reduce((s, p) => s + (p[k] || 0), 0) / arr.length : null);

    d.sample = {
      n: acts.length,
      from: new Date(from).toISOString(),
      to: new Date(to).toISOString(),
      spanDays: round(spanDays, 1),
      perDay: round(acts.length / spanDays, 2),
      mix: {
        originals: originals.length,
        replies: replies.length,
        threads: threads.length,
        reposts: reposts.length,
        quotes: own.filter((p) => p.quote).length,
      },
      // timestamps (ms) of everything it did, so each viewer's browser can bin them into its own time zone
      times: acts.map((p) => p.ts),
      victims: count(replies.map((p) => p.replyTo)).slice(0, 3).map(([handle, times]) => ({ handle, times })),
      echoes: count(reposts.map((p) => p.repostOf)).slice(0, 3).map(([handle, times]) => ({ handle, times })),
      words: topWords(own.map((p) => p.text || '')),
      top: top
        ? {
            id: top.id,
            text: top.text || '',
            likes: top.likes,
            reposts: top.reposts,
            replies: top.replies,
            views: top.views ?? null,
            at: new Date(top.ts).toISOString(),
            url: `https://x.com/${handle}/status/${top.id}`,
          }
        : null,
      silence: gap.from ? { days: round(gap.days, 1), from: new Date(gap.from).toISOString(), to: new Date(gap.to).toISOString() } : null,
      lastSeen: new Date(to).toISOString(),
      avgLikes: own.length ? round(avg(own, 'likes'), 1) : null,
      avgViews: withViews.length ? Math.round(avg(withViews, 'views')) : null,
      totalViews: withViews.length ? withViews.reduce((s, p) => s + p.views, 0) : null,
      totalLikes: own.reduce((s, p) => s + (p.likes || 0), 0),
      // one compact row per own post, so the viewer's browser can find patterns in its own time zone:
      // [time ms, likes, views, kind 0 post / 1 reply / 2 thread, has media 0/1, characters]
      posts: own.map((p) => [p.ts, Number.isFinite(p.likes) ? p.likes : null, Number.isFinite(p.views) ? p.views : null,
        p.replyTo ? (p.replyTo.toLowerCase() === lc ? 2 : 1) : 0, p.media ? 1 : 0, textLen(p.text)]),
      text: textStats(own.map((p) => p.text || '')),
      streak: streak.days > 1
        ? { days: streak.days, from: new Date((streak.end - streak.days + 1) * DAY).toISOString(), to: new Date(streak.end * DAY).toISOString() }
        : null,
    };
  }

  d.possession = diagnose(d);
  return d;
}

function textLen(t) {
  // what the author typed: no leading @replies, no links
  return [...String(t || '').replace(/^(@\w+\s*)+/, '').replace(/https?:\/\/\S+/g, '').trim()].length;
}

function textStats(texts) {
  const body = texts.map((t) => String(t).replace(/^(@\w+\s*)+/, '').replace(/https?:\/\/\S+/g, '').trim()).filter(Boolean);
  const emoji = [];
  let questions = 0, laughs = 0, caps = 0, lower = 0, gm = 0;
  for (const t of body) {
    for (const m of t.matchAll(/\p{Extended_Pictographic}/gu)) emoji.push(m[0]);
    if (/\?\s*$/.test(t)) questions++;
    laughs += (t.match(/\b(lol+|lmao+|lmfao|haha+|hehe+|rofl|💀|😭|😂)/giu) || []).length;
    const letters = t.replace(/[^A-Za-z]/g, '');
    if (letters.length >= 8 && letters === letters.toUpperCase()) caps++;
    if (letters.length >= 8 && letters === letters.toLowerCase()) lower++;
    if (/^(gm|gn)\b/i.test(t)) gm++;
  }
  return {
    n: body.length,
    questions, laughs, caps, lower, gm,
    emoji: count(emoji).slice(0, 3).map(([e, times]) => ({ e, times })),
    emojiPosts: body.filter((t) => /\p{Extended_Pictographic}/u.test(t)).length,
  };
}

function nextBirthday(joined, now) {
  const j = new Date(joined), n = new Date(now);
  let b = Date.UTC(n.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate());
  const today = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate());
  if (b < today) b = Date.UTC(n.getUTCFullYear() + 1, j.getUTCMonth(), j.getUTCDate());
  return Math.round((b - today) / DAY);
}

// One personality per account. Every candidate trait gets a score (1 = just meets its bar,
// capped at 3) and the strongest one wins, so heavy repliers on CT don't all get the same label.
export function diagnose(d) {
  const s = d.sample;
  const pct = (x) => Math.round(x * 100);
  if (d.user.protected && !s) {
    return { id: 'sealed', title: 'Private Account Energy', line: 'you have to send a request just to see them.', because: 'This account is protected. Only approved followers can see their posts.' };
  }
  if (!s || s.n < 5) {
    return { id: 'sleeper', title: 'The Lurker', line: 'reads everything. says nothing.', because: s ? `Only ${s.n} recent posts could be found.` : 'No recent posts could be read.' };
  }
  const own = s.mix.originals + s.mix.replies + s.mix.threads;
  const replyShare = s.mix.replies / s.n, repostShare = s.mix.reposts / s.n;
  const eng = s.avgLikes != null && d.user.followers > 0 ? s.avgLikes / d.user.followers : 0;
  const t = s.text || { n: 0 };
  const mine = (s.posts || []).filter((p) => p[3] !== 1);
  const media = mine.length >= 6 ? mine.filter((p) => p[4]).length / mine.length : 0;
  const v = s.victims[0];
  const C = [];
  const add = (score, r) => { if (score >= 1) C.push({ score: Math.min(score, 3), ...r }); };
  add(s.perDay / 15, { id: 'poltergeist', noun: 'Yapper', adj: 'Chronically Online', fact: `${s.perDay} posts a day`, title: 'The Yapper', line: 'will post through it. and through everything else.', because: `${s.perDay} posts a day across their last ${s.n}.` });
  add(replyShare / 0.8, { id: 'whisperer', noun: 'Reply Guy', adj: 'Reply-Addicted', fact: `${pct(replyShare)}% of their posts are replies`, title: 'The Reply Guy', line: "lives in other people's mentions.", because: `${pct(replyShare)}% of their last ${s.n} posts were replies to others.` });
  if (v && s.mix.replies >= 8) add((v.times / s.mix.replies) / 0.2 * (v.times >= 6 ? 1 : 0), { id: 'superfan', noun: 'Superfan', adj: 'Obsessed', fan: v?.handle, fact: `${v?.times} replies to @${v?.handle} alone`, title: 'The Superfan', line: `lives in @${v.handle}'s replies. @${v.handle} has not noticed.`, because: `${v.times} of their ${s.mix.replies} replies went to @${v.handle}.` });
  add(repostShare / 0.45, { id: 'echo', noun: 'Retweeter', adj: 'Copy-Paste', fact: `${pct(repostShare)}% of their posts are reposts`, title: 'The Retweeter', line: "shares other people's thoughts. keeps none of their own.", because: `${pct(repostShare)}% of their last ${s.n} posts were reposts.` });
  if (own >= 5 && d.user.followers >= 100) add(eng / 0.01, { id: 'preacher', noun: 'Main Character', adj: 'Lowkey Famous', fact: `${s.avgLikes} likes on an average post`, title: 'Main Character', line: 'when they post, people actually show up.', because: `their posts average ${s.avgLikes} likes, ${(eng * 100).toFixed(1)}% of their followers.` });
  add(s.perDay > 0 ? 0.3 / s.perDay : 3, { id: 'ghost', noun: 'Ghost', adj: 'Mysterious', fact: `only ${s.perDay} posts a day`, title: 'The Ghoster', line: 'shows up, posts once, vanishes for weeks.', because: `${s.perDay} posts a day across their last ${s.n}.` });
  if (t.n >= 8) {
    add((t.laughs / t.n) / 0.3, { id: 'lmao', noun: 'lmao Machine', adj: 'Giggling', fact: `${t.laughs} lols and 💀s in ${t.n} posts`, title: 'The lmao Machine', line: 'laughs at everything. even this.', because: `${t.laughs} laughs (lol, lmao, 💀, 😭) in their last ${t.n} posts.` });
    add((t.questions / t.n) / 0.25, { id: 'question', noun: 'Question Mark', adj: 'Confused', fact: `${pct(t.questions / Math.max(t.n, 1))}% of their posts end in a question mark`, title: 'The Question Mark', line: 'ends every single thought with a question?', because: `${pct(t.questions / t.n)}% of their last ${t.n} posts end in a question mark.` });
    add((t.emojiPosts / t.n) / 0.5, { id: 'emoji', noun: 'Emoji Guy', adj: '💀-Spamming', fact: `emojis in ${pct(t.emojiPosts / Math.max(t.n, 1))}% of their posts`, title: 'The Emoji Guy', line: 'speaks fluent 💀.', because: `${pct(t.emojiPosts / t.n)}% of their last ${t.n} posts have an emoji.` });
    add((t.caps / t.n) / 0.15, { id: 'caps', noun: 'Caps Lock Guy', adj: 'LOUD', fact: `${pct(t.caps / Math.max(t.n, 1))}% of their posts in all caps`, title: 'The Caps Lock', line: 'NEVER LEARNED HOW TO TURN IT OFF.', because: `${pct(t.caps / t.n)}% of their last ${t.n} posts are in all caps.` });
  }
  add(media / 0.72, { id: 'screens', noun: 'Screenshot Guy', adj: 'Receipt-Holding', fact: `a picture on ${pct(media)}% of their own posts`, title: 'The Screenshot Guy', line: 'never posts without receipts.', because: `${pct(media)}% of their own posts have a picture or video.` });
  add((s.mix.quotes / s.n) / 0.3, { id: 'quoter', noun: 'Quote Tweeter', adj: 'Opinionated', fact: `${pct(s.mix.quotes / s.n)}% quote posts`, title: 'The Quote Tweeter', line: "can't agree with anyone without adding a take.", because: `${pct(s.mix.quotes / s.n)}% of their last ${s.n} posts were quote posts.` });
  add((s.mix.threads / s.n) / 0.3, { id: 'threader', noun: 'Thread Guy', adj: 'Long-Winded', fact: `${pct(s.mix.threads / s.n)}% of their posts are threads`, title: 'The Thread Guy', line: '1/ every single time.', because: `${pct(s.mix.threads / s.n)}% of their last ${s.n} posts continue their own thread.` });
  if (d.about?.nameChanges != null) add(d.about.nameChanges / 8, { id: 'rebrand', noun: 'Shapeshifter', adj: 'Identity-Crisis', fact: `${d.about?.nameChanges} username changes`, title: 'The Rebrand', line: 'new @, same person. again.', because: `changed their @ ${d.about.nameChanges} times.` });
  if (d.lifetime.likesPerPost != null) add(d.lifetime.likesPerPost / 10, { id: 'lurker', noun: 'Lurker', adj: 'Silent', fact: `${d.lifetime.likesPerPost} likes for every post they write`, title: 'The Lurker', line: 'likes everything. posts nothing.', because: `${d.lifetime.likesPerPost} likes for every post they've written.` });
  if (C.length) {
    C.sort((a, b) => b.score - a.score);
    return personalise(C, d);
  }
  return { id: 'haunted', title: 'The Situationship', line: 'posts a bit, replies a bit, commits to nothing.', because: `${s.perDay} posts a day, ${pct(replyShare)}% replies, ${pct(repostShare)}% reposts.` };
}

// Builds a label nobody else gets: the strongest trait is the noun, the second one the adjective,
// the account's own most used word or favourite person fills in when there is no second trait,
// and the roast line stacks the real numbers behind the top traits.
function personalise(C, d) {
  const [a] = C, w = d.sample?.words?.[0]?.word;
  // heavy replying is everywhere on CT, so for a Yapper it is no flavour at all: use their own word instead
  const rest2 = C.slice(1).filter((x) => !(a.id === 'poltergeist' && x.id === 'whisperer'));
  const [b, c] = rest2;
  let title;
  if (a.id === 'superfan') title = `@${a.fan}'s #1 Fan`;
  else if (b && b.id !== a.id) title = b.id === 'superfan' ? `@${b.fan}'s ${a.noun}` : `The ${b.adj} ${a.noun}`;
  else if (w && w.length <= 12) title = `The “${w}” ${a.noun}`;
  else title = `The ${a.noun}`;
  const extra = [b, c].filter(Boolean).map((x) => x.fact);
  if (w) extra.push(`won't stop saying "${w}"`);
  const line = a.line + (extra.length ? ` also: ${extra.slice(0, 2).join(', and ')}.` : '');
  const { score, noun, adj, fact, fan, ...rest } = a;
  return { ...rest, title, line, traits: C.slice(0, 3).map((x) => x.id) };
}
