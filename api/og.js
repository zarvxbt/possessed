// The link-preview image X shows when someone posts a /u/<handle> link.
import { ImageResponse } from '@vercel/og';

export const config = { runtime: 'edge' };

const h = (type, props, ...children) => ({ type, props: { ...props, children: children.length > 1 ? children : children[0] } });

async function display() {
  try {
    // An old user agent makes Google Fonts serve a TTF, which the renderer can read.
    const css = await (await fetch('https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@1', { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 6.1) AppleWebKit/534.30 (KHTML, like Gecko) Safari/534.30' } })).text();
    const url = /src: url\((.+?)\) format\('(?:truetype|opentype)'\)/.exec(css)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch {
    return null;
  }
}

export default async function handler(req) {
  const { searchParams, origin } = new URL(req.url);
  const u = (searchParams.get('u') || '').replace(/^@/, '');
  if (!/^[A-Za-z0-9_]{1,15}$/.test(u)) return new Response('bad handle', { status: 400 });

  let d = null;
  try {
    const r = await fetch(`${origin}/api/dossier?u=${u}`);
    if (r.ok) d = await r.json();
  } catch {}
  const font = await display();
  const handle = d?.user?.handle || u;
  const title = d?.possession?.title || 'a mystery';
  const avatar = d?.user?.avatar || null;

  const F = font ? 'Serif' : 'serif';
  const el = h('div', { style: { width: 1200, height: 630, display: 'flex', alignItems: 'center', background: '#D7FF3F', color: '#121014', padding: '0 80px', border: '14px solid #121014' } },
    avatar
      ? h('img', { src: avatar, width: 340, height: 340, style: { borderRadius: 999, objectFit: 'cover', border: '10px solid #121014', boxShadow: '16px 16px 0 #121014' } })
      : h('div', { style: { width: 340, height: 340, borderRadius: 999, background: '#B7A2FF', border: '10px solid #121014', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 170, fontWeight: 800 } }, handle[0].toUpperCase()),
    h('div', { style: { display: 'flex', flexDirection: 'column', marginLeft: 64, flex: 1 } },
      h('div', { style: { fontSize: 40, fontWeight: 800, display: 'flex', alignItems: 'center' } }, h('div', { style: { width: 34, height: 34, borderRadius: 999, background: '#FF4D2E', border: '4px solid #121014', marginRight: 12, display: 'flex' } }), 'roasted.'),
      h('div', { style: { fontSize: 66, fontWeight: 800, lineHeight: 1, marginTop: 28, letterSpacing: -2 } }, '@' + handle),
      h('div', { style: { fontSize: 66, fontWeight: 800, lineHeight: 1, color: '#FF4D2E', letterSpacing: -2 } }, 'GOT ROASTED.'),
      h('div', { style: { fontSize: 24, marginTop: 30, letterSpacing: 4 } }, 'X PERSONALITY'),
      h('div', { style: { fontSize: 54, fontFamily: F, fontStyle: 'italic', marginTop: 4 } }, title)
    )
  );

  return new ImageResponse(el, {
    width: 1200,
    height: 630,
    fonts: font ? [{ name: 'Serif', data: font, weight: 400, style: 'italic' }] : undefined,
    headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' },
  });
}
