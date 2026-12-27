// Чат бота @FasilaArabiaBot: Cloudflare Worker `bot`.
// Секрет BOT_TOKEN (токен из BotFather), переменные BOT_ID (номер бота) и SELF_URL (адрес этого Worker).
// По расписанию Worker сам выставляет описание, команды, кнопку меню и вебхук, если тексты изменились.
const APP_URL = 'https://aliaim1962-oss.github.io/fasila/';

export const TEXT = {
  // Видно в пустом чате до нажатия «Старт», до 512 знаков.
  description: `Арабский с нуля по Мединскому курсу.

🌱 Короткие уроки: буквы, слова, фразы
🔊 Озвучка и задания на слух
📖 Словарь со словами на повторение
🌴 Свой сад: чем больше учитесь, тем больше в нём пальм

Нажмите «Старт», и начнём.`,
  // Видно в профиле бота и в пересланной ссылке, до 120 знаков.
  short: 'Арабский с нуля по Мединскому курсу: короткие уроки, озвучка, словарь и свой пальмовый сад 🌴',
  start: (name) => `Ас-саляму алейкум${name ? `, ${name}` : ''}! 🌱

«Фасиля» (فسيلة) по-арабски значит «саженец пальмы». Вы проходите уроки, и саженец растёт.

Начните с арабских букв. Если вы уже читаете, переходите сразу к первому тому Мединского курса.`,
  help: `Как всё устроено:

🌱 Уроки: буквы и первый том Мединского курса, по порядку
📖 Словарь: слова из уроков, их можно слушать подряд
🌴 Мой сад: за очки сажайте и поливайте пальмы

Прогресс сохраняется в вашем Telegram.`,
  other: 'Отвечать на сообщения я пока не умею. Все уроки в приложении, откройте его кнопкой ниже 👇',
  open: '🌴 Открыть «Фасилю»',
  menu: 'Учиться',
  commands: [
    { command: 'start', description: 'Начать' },
    { command: 'help', description: 'Как всё устроено' },
  ],
};

const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const secretOf = (token) => sha(`fasila-webhook:${token}`);

// Ответ на сообщение или null. Отвечаем только в личном чате: в группах кнопка web_app не работает.
export function answer(update) {
  const m = update?.message;
  if (m?.chat?.type !== 'private') return null;
  const cmd = /^\/(\w+)/.exec(m.text ?? '')?.[1];
  const name = [...(m.from?.first_name ?? '')].slice(0, 40).join('').trim();
  const text = cmd === 'start' ? TEXT.start(name) : cmd === 'help' ? TEXT.help : TEXT.other;
  return { method: 'sendMessage', chat_id: m.chat.id, text, reply_markup: { inline_keyboard: [[{ text: TEXT.open, web_app: { url: APP_URL } }]] } };
}

// Возвращает true, если пришлось что-то обновить. Вебхук ставится последним: после сбоя всё повторится.
export async function setup(env, call) {
  const token = env.BOT_TOKEN?.trim();
  if (!token) return false;
  if (token.split(':')[0] !== env.BOT_ID) throw new Error('BOT_TOKEN от другого бота');
  call ??= async (method, body = {}) => {
    const r = await (await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
    if (!r.ok) throw new Error(`${method}: ${r.description}`);
    return r.result;
  };
  const version = (await sha(JSON.stringify([TEXT, String(TEXT.start), APP_URL]))).slice(0, 12);
  const url = `${env.SELF_URL}?v=${version}`;
  if ((await call('getWebhookInfo')).url === url) return false;
  await call('setMyDescription', { description: TEXT.description });
  await call('setMyShortDescription', { short_description: TEXT.short });
  await call('setMyCommands', { commands: TEXT.commands });
  await call('setChatMenuButton', { menu_button: { type: 'web_app', text: TEXT.menu, web_app: { url: APP_URL } } });
  await call('setWebhook', { url, secret_token: await secretOf(token), allowed_updates: ['message'] });
  return true;
}

export default {
  async fetch(req, env) {
    const token = env.BOT_TOKEN?.trim();
    if (req.method !== 'POST') return Response.json({ token: !!token });
    if (!token || req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== await secretOf(token)) return new Response('unauthorized', { status: 401 });
    const out = answer(await req.json().catch(() => null));
    return out ? Response.json(out) : new Response('ok');
  },
  async scheduled(_event, env) {
    if (await setup(env)) console.log('Чат бота настроен');
  },
};
