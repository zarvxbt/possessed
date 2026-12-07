// Optional: the official X API (pay-per-use). Used only when X_BEARER_TOKEN is set,
// as the primary source (DATA_SOURCE=x) or as a fallback when FxTwitter's timeline fails.
// Cost at X's published rates: about $0.01 per profile + $0.005 per post read.

const API = 'https://api.x.com/2';
const token = () => process.env.X_BEARER_TOKEN;

async function x(path) {
  const r = await fetch(API + path, { headers: { Authorization: `Bearer ${token()}` } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`x_api_${r.status}`);
  return r.json();
}

export const hasOfficial = () => !!token();

export async function xProfile(handle) {
  const j = await x(`/users/by/username/${encodeURIComponent(handle)}?user.fields=created_at,description,location,profile_image_url,public_metrics,protected,verified_type,profile_banner_url`);
  const u = j?.data;
  if (!u) return null;
  return {
    id: u.id,
    handle: u.username,
    name: u.name,
    bio: u.description || '',
    location: u.location || '',
    avatar: u.profile_image_url ? u.profile_image_url.replace(/_normal(\.\w+)$/, '_400x400$1') : null,
    banner: u.profile_banner_url ? u.profile_banner_url + '/1500x500' : null,
    followers: u.public_metrics?.followers_count ?? 0,
    following: u.public_metrics?.following_count ?? 0,
    posts: u.public_metrics?.tweet_count ?? 0,
    likesGiven: u.public_metrics?.like_count ?? 0,
    media: u.public_metrics?.media_count ?? 0,
    joined: u.created_at,
    verified: u.verified_type && u.verified_type !== 'none' ? u.verified_type : null,
    protected: !!u.protected,
  };
}

export async function xTimeline(userId, handle, max = 100) {
  const q = `/users/${userId}/tweets?max_results=${Math.min(100, max)}&tweet.fields=created_at,public_metrics,referenced_tweets,in_reply_to_user_id&expansions=referenced_tweets.id.author_id,in_reply_to_user_id&user.fields=username`;
  const j = await x(q);
  if (!j?.data) return [];
  const users = new Map((j.includes?.users || []).map((u) => [u.id, u.username]));
  const refs = new Map((j.includes?.tweets || []).map((t) => [t.id, t]));
  return j.data.map((t) => {
    const rt = t.referenced_tweets?.find((r) => r.type === 'retweeted');
    const orig = rt ? refs.get(rt.id) : null;
    const m = t.public_metrics || {};
    return {
      id: t.id,
      ts: Date.parse(t.created_at),
      author: handle,
      repostedBy: rt ? handle : null,
      repostOf: rt ? users.get(orig?.author_id) || null : null,
      replyTo: t.in_reply_to_user_id ? users.get(t.in_reply_to_user_id) || null : null,
      quote: !!t.referenced_tweets?.some((r) => r.type === 'quoted'),
      text: rt ? '' : t.text,
      likes: m.like_count ?? null,
      reposts: m.retweet_count ?? null,
      replies: m.reply_count ?? null,
      views: m.impression_count ?? null,
    };
  });
}
