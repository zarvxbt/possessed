// Serves the page for /u/<handle> with link-preview tags, so a posted link shows that account's poster.
let html = null;

export default async function handler(req, res) {
  const u = String(req.query.u || '');
  const ok = /^[A-Za-z0-9_]{1,15}$/.test(u);
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const base = `${proto}://${req.headers.host}`;
  try {
    html ??= await (await fetch(`${base}/index.html`)).text();
  } catch {
    res.status(302).setHeader('Location', '/');
    res.send('');
    return;
  }
  const meta = ok
    ? [
        `<meta property="og:title" content="@${u} is possessed. Walk through the house.">`,
        `<meta property="og:description" content="A horror film made from @${u}'s real public X data.">`,
        `<meta property="og:image" content="${base}/api/og?u=${u}">`,
        `<meta property="og:url" content="${base}/u/${u}">`,
        `<meta name="twitter:card" content="summary_large_image">`,
        `<meta name="twitter:image" content="${base}/api/og?u=${u}">`,
      ].join('\n')
    : '';
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600');
  res.status(200).send(html.replace('<!--OG-->', meta));
}
