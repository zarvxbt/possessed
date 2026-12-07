// The link-preview image X shows when someone posts a /u/<handle> link.
import { ImageResponse } from '@vercel/og';

export const config = { runtime: 'edge' };

const h = (type, props, ...children) => ({ type, props: { ...props, children: children.length > 1 ? children : children[0] } });

async function cinzel() {
  try {
    // An old user agent makes Google Fonts serve a TTF, which the renderer can read.
    const css = await (await fetch('https://fonts.googleapis.com/css2?family=Cinzel:wght@900', { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 6.1) AppleWebKit/534.30 (KHTML, like Gecko) Safari/534.30' } })).text();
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
  const font = await cinzel();
  const handle = d?.user?.handle || u;
  const title = d?.possession?.title || 'Something';
  const avatar = d?.user?.avatar || null;

  const el = h('div', { style: { width: 1200, height: 630, display: 'flex', background: '#070507', color: '#ebe4d3', fontFamily: font ? 'Cinzel' : 'serif' } },
    h('div', { style: { width: 630, height: 630, display: 'flex', position: 'relative' } },
      avatar ? h('img', { src: avatar, width: 630, height: 630, style: { objectFit: 'cover' } }) : h('div', { style: { width: 630, height: 630, background: '#2a2024' } }),
      h('div', { style: { position: 'absolute', inset: 0, display: 'flex', background: 'linear-gradient(90deg, rgba(150,0,20,.55), rgba(7,5,7,.95))' } })
    ),
    h('div', { style: { flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 56px 0 24px' } },
      h('div', { style: { fontSize: 22, letterSpacing: 8, color: '#8f877b' } }, 'BASED ON A TRUE ACCOUNT'),
      h('div', { style: { fontSize: 40, marginTop: 28 } }, '@' + handle),
      h('div', { style: { fontSize: 26, color: '#b9ad97', marginTop: 6 } }, 'is possessed by'),
      h('div', { style: { fontSize: 64, lineHeight: 1, color: '#fff', marginTop: 14, textShadow: '0 0 30px #e0182d' } }, title),
      h('div', { style: { fontSize: 22, color: '#e0182d', marginTop: 40, letterSpacing: 4 } }, 'WALK THROUGH THE HOUSE')
    )
  );

  return new ImageResponse(el, {
    width: 1200,
    height: 630,
    fonts: font ? [{ name: 'Cinzel', data: font, weight: 900, style: 'normal' }] : undefined,
    headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' },
  });
}
