// Общий рейтинг садов: Cloudflare Worker и база D1 (привязка DB), переменная BOT_ID: номер бота.
// Игрока подтверждает подпись Telegram, токен бота серверу не нужен:
// https://core.telegram.org/bots/webapps#validating-data-for-third-party-use
const TG_KEY = 'e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d';
const ORIGIN = 'https://aliaim1962-oss.github.io';
const TOP = 20, MAX = 2000, MAX_AGE = 86400, MAX_BODY = 8192;
const int = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
const cors = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' };
const reply = (body, status = 200) => Response.json(body, { status, headers: cors });

// Возвращает игрока или null, если подпись неверна или устарела.
export async function player(initData, botId, keyHex = TG_KEY) {
  try {
    const p = new URLSearchParams(initData), sign = p.get('signature');
    const age = Date.now() / 1000 - Number(p.get('auth_date'));
    if (!sign || !(age > -300 && age < MAX_AGE)) return null;
    p.delete('hash'); p.delete('signature');
    const text = `${botId}:WebAppData\n` + [...p].map(([k, v]) => `${k}=${v}`).sort().join('\n');
    const key = await crypto.subtle.importKey('raw', Uint8Array.from(keyHex.match(/../g), (h) => parseInt(h, 16)), 'Ed25519', false, ['verify']);
    const sig = Uint8Array.from(atob(sign.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    if (!await crypto.subtle.verify('Ed25519', key, sig, new TextEncoder().encode(text))) return null;
    const user = JSON.parse(p.get('user'));
    return Number.isSafeInteger(user?.id) ? user : null;
  } catch { return null; }
}

// action: join, sync (обновляет только тех, кто участвует), leave.
// Число пальм присылает приложение, сервер проверяет лишь его вид.
export async function rating(db, user, action, g) {
  const q = (sql, ...v) => db.prepare(sql).bind(...v);
  if (action === 'leave') await q('DELETE FROM gardens WHERE tg_id = ?', user.id).run();
  else if (action === 'join' || action === 'sync') {
    if (!g || !int(g.c, MAX) || !int(g.r, g.c) || !int(g.w, 1) || typeof g.d !== 'string' || !/^[0-3]{0,4}$/.test(g.d)) return null;
    const row = [[...String(user.first_name ?? '')].slice(0, 20).join('').trim() || 'Игрок', g.c, g.r, g.d, g.w, Math.floor(Date.now() / 1000)];
    if (action === 'join') await q('INSERT INTO gardens (name, palms, ripe, decor, who, updated, tg_id) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (tg_id) DO NOTHING', ...row, user.id).run();
    await q('UPDATE gardens SET name = ?, palms = ?, ripe = ?, decor = ?, who = ?, updated = ? WHERE tg_id = ?', ...row, user.id).run();
  } else return null;

  const { results } = await db.prepare(`SELECT tg_id, name, palms, ripe, decor, who FROM gardens ORDER BY palms DESC, ripe DESC, tg_id LIMIT ${TOP}`).all();
  const { n: total } = await db.prepare('SELECT count(*) AS n FROM gardens').first();
  const me = await q('SELECT palms, ripe FROM gardens WHERE tg_id = ?', user.id).first();
  const place = me && 1 + (await q('SELECT count(*) AS n FROM gardens WHERE palms > ?1 OR (palms = ?1 AND (ripe > ?2 OR (ripe = ?2 AND tg_id < ?3)))', me.palms, me.ripe, user.id).first()).n;
  // Номера Telegram наружу не отдаём.
  return { total, place, top: results.map((r) => ({ n: r.name, c: r.palms, r: r.ripe, d: r.decor, w: r.who, me: r.tg_id === user.id })) };
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return reply({ error: 'POST only' }, 405);
    const text = await req.text();
    if (text.length > MAX_BODY) return reply({ error: 'too large' }, 413);
    let b; try { b = JSON.parse(text); } catch { return reply({ error: 'bad json' }, 400); }
    const user = await player(b?.initData, env.BOT_ID);
    if (!user) return reply({ error: 'unauthorized' }, 401);
    const out = await rating(env.DB, user, b.action, b.garden);
    return out ? reply(out) : reply({ error: 'bad request' }, 400);
  },
};
