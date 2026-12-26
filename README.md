# Фасиля · Fasila · فسيلة

Мини-апп @FasilaArabiaBot для изучения арабского по Мединскому курсу. Приложение в файле `index.html`, озвучка в папке `audio/`, сборка не нужна.

## Как изменить
- Название: объект `APP` в `index.html` и тег `<title>` в начале файла.
- Уроки: массив `units`. Пальма растёт по доле пройденных уроков.
- Прогресс хранится в Telegram CloudStorage, вне Telegram в памяти браузера.
- Озвучка: после изменения слов запустить `tools/make-audio.mjs`, он допишет недостающие фразы через ElevenLabs. Без записи слово читает голос устройства, если он есть. Ключ ElevenLabs в репозиторий не класть.
- `avatar.png`: картинка профиля бота.

## Запуск
1. Публичный репозиторий `fasila` на GitHub, файл `index.html` в корне, Settings → Pages → Deploy from a branch → main.
2. Адрес приложения: https://aliaim1962-oss.github.io/fasila/
3. @BotFather → бот → Mini Apps → Main App → вставить адрес.
4. Аватар: @BotFather → `/setuserpic` → бот → отправить `avatar.png`.
