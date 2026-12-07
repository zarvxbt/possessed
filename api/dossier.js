import { fxProfile, fxAbout, fxTimeline } from '../lib/fx.js';
import { hasOfficial, xProfile, xTimeline } from '../lib/xofficial.js';
import { buildDossier } from '../lib/compute.js';

const HANDLE = /^[A-Za-z0-9_]{1,15}$/;
const PAGES = Number(process.env.TIMELINE_PAGES || 8);

export default async function handler(req, res) {
  const u = String(req.query.u || '').replace(/^@/, '').trim();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (!HANDLE.test(u)) {
    res.status(400).send(JSON.stringify({ error: 'bad_handle' }));
    return;
  }
  const useX = process.env.DATA_SOURCE === 'x' && hasOfficial();
  try {
    let user, about = null, posts = [], timelineError = false, partial = false, source = 'fxtwitter';

    if (useX) {
      source = 'x-api';
      user = await xProfile(u);
      if (user && !user.protected) posts = await xTimeline(user.id, user.handle);
    } else {
      user = await fxProfile(u);
      if (user) {
        const [a, t] = await Promise.all([fxAbout(user.handle).catch(() => null), user.protected ? { posts: [], error: false } : fxTimeline(user.handle, PAGES)]);
        about = a;
        posts = t.posts;
        timelineError = t.error;
        partial = !!t.partial;
        // FxTwitter's timeline failed: fall back to the official API if a key is configured.
        if (timelineError && hasOfficial()) {
          try {
            const xu = await xProfile(user.handle);
            if (xu) {
              posts = await xTimeline(xu.id, xu.handle);
              timelineError = false;
              source = 'fxtwitter+x-api';
            }
          } catch {}
        }
      }
    }

    if (!user) {
      res.setHeader('Cache-Control', 'no-store'); // a 404 from the free API can be a hiccup; never cache it
      res.status(404).send(JSON.stringify({ error: 'not_found' }));
      return;
    }

    const dossier = buildDossier(user, about, posts, { source, timelineError });
    // Cache at Vercel's edge: protects the free API and makes repeat visits instant.
    res.setHeader('Cache-Control', timelineError || partial ? 'public, s-maxage=120' : 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.status(200).send(JSON.stringify(dossier));
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).send(JSON.stringify({ error: 'upstream', detail: String(e.message || e) }));
  }
}
