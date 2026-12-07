// Same-origin proxy for X profile pictures and banners, so the page can draw them
// on a canvas (for the downloadable poster). Only X's own image host is allowed.

const ALLOWED = /^https:\/\/pbs\.twimg\.com\/(profile_images|profile_banners)\//;

export default async function handler(req, res) {
  const url = String(req.query.u || '');
  if (!ALLOWED.test(url)) {
    res.status(400).send('bad url');
    return;
  }
  try {
    const r = await fetch(url);
    if (!r.ok) {
      res.status(r.status).send('upstream');
      return;
    }
    const type = r.headers.get('content-type') || 'image/jpeg';
    if (!type.startsWith('image/')) {
      res.status(415).send('not an image');
      return;
    }
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800');
    res.status(200).send(buf);
  } catch {
    res.status(502).send('upstream');
  }
}
