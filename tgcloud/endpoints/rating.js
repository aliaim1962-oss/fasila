import { EndpointError } from 'sdk';
import { db, sql } from 'sdk/db';

const TOP = 20, MAX = 2000;
const int = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;

// input: { action: 'sync' | 'join' | 'leave', garden: { c: пальм, r: взрослых, d: украшения, w: человечек } }
// sync обновляет сад только у тех, кто уже участвует. Числа присылает приложение, сервер проверяет лишь их вид.
export default async function (input, ctx) {
  const user = ctx.initData?.user;
  if (!user?.id) throw new EndpointError('Откройте приложение из Telegram.');
  const { action, garden: g } = input ?? {};

  if (action === 'leave') await db.run(sql`DELETE FROM gardens WHERE tg_id = ${user.id}`);
  else if (action === 'join' || action === 'sync') {
    if (!g || !int(g.c, MAX) || !int(g.r, g.c) || !int(g.w, 1) || typeof g.d !== 'string' || !/^[0-3]{0,4}$/.test(g.d))
      throw new EndpointError('Неверные данные сада.');
    const name = [...(user.first_name ?? '')].slice(0, 20).join('').trim() || 'Игрок', now = Math.floor(Date.now() / 1000);
    if (action === 'join')
      await db.run(sql`INSERT INTO gardens (tg_id, name, palms, ripe, decor, who, updated) VALUES (${user.id}, ${name}, ${g.c}, ${g.r}, ${g.d}, ${g.w}, ${now}) ON CONFLICT (tg_id) DO NOTHING`);
    await db.run(sql`UPDATE gardens SET name = ${name}, palms = ${g.c}, ripe = ${g.r}, decor = ${g.d}, who = ${g.w}, updated = ${now} WHERE tg_id = ${user.id}`);
  } else throw new EndpointError('Неизвестное действие.');

  const rows = await db.all(sql`SELECT tg_id, name, palms, ripe, decor, who FROM gardens ORDER BY palms DESC, ripe DESC, tg_id LIMIT ${TOP}`);
  const { n: total } = await db.get(sql`SELECT count(*) AS n FROM gardens`);
  const mine = await db.get(sql`SELECT palms, ripe FROM gardens WHERE tg_id = ${user.id}`);
  let place = null;
  if (mine) {
    const { n } = await db.get(sql`SELECT count(*) AS n FROM gardens WHERE palms > ${mine.palms} OR (palms = ${mine.palms} AND (ripe > ${mine.ripe} OR (ripe = ${mine.ripe} AND tg_id < ${user.id})))`);
    place = n + 1;
  }
  // Номера Telegram наружу не отдаём.
  return { total, place, top: rows.map((r) => ({ n: r.name, c: r.palms, r: r.ripe, d: r.decor, w: r.who, me: r.tg_id === user.id })) };
}
