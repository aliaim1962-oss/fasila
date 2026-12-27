import { table, integer, text, index } from 'sdk/db';

// Рейтинг садов. Строка появляется, только когда игрок сам нажал «Участвовать».
export const gardens = table('gardens', {
  tgId: integer('tg_id').primaryKey(),
  name: text('name').notNull(),
  palms: integer('palms').notNull(),
  ripe: integer('ripe').notNull(),
  decor: text('decor').notNull(),
  who: integer('who').notNull(),
  updated: integer('updated').notNull(),
}, (t) => ({
  rank: index('idx_gardens_rank').on(t.palms, t.ripe),
}));
