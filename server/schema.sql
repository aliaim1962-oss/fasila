-- Рейтинг садов. Строка появляется, только когда игрок сам нажал «Участвовать».
CREATE TABLE IF NOT EXISTS gardens (
  tg_id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  palms INTEGER NOT NULL,
  ripe INTEGER NOT NULL,
  decor TEXT NOT NULL,
  who INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gardens_rank ON gardens (palms DESC, ripe DESC, tg_id);
