# Стійкий крок

[Відкрити сайт](https://stiikyi-krok.pages.dev) · [Перевірки та публікації](https://github.com/nazarKuznetsov/stiykiy_krok/actions/workflows/pages.yml)

Навчальний проєкт для підготовки до розмови з лікарем. Вісім відповідей залишаються у вкладці, а персональна пам’ятка PDF формується на пристрої. На головній сторінці є три демонстраційні пакети послуг. Запису на медичний прийом і приймання платежів немає.

## Локальна перевірка

Відкрийте `site/index.html` або запустіть `python3 -m http.server 8080 --bind 127.0.0.1 --directory site`. Для тестів потрібні Node.js 24, Python 3.11 або новіший і Google Chrome.

```sh
npm ci --ignore-scripts
npm test
npm run build
python3 -m venv .scratch/venv
.scratch/venv/bin/pip install pypdf==6.21.4
PY="$PWD/.scratch/venv/bin/python" npm run test:browser
```

Тести використовують SQLite у пам’яті та імітують мережеві відповіді Telegram і hCaptcha. Вони не надсилають реальних заявок.

## Публікація

GitHub Actions перевіряє pull requests до `main`. Після оновлення `main` проходять ті самі перевірки, потім публікуються статичні файли з `site/` та Pages Functions із `functions/`. Повторний запуск доступний через Run workflow на `main`. Для повернення попередньої версії створіть новий коміт зі скасуванням змін.

Секрети середовища GitHub `production` доступні для публікації з `main`.

| Секрет | Призначення |
|---|---|
| `CLOUDFLARE_API_TOKEN` | [Токен з правом Cloudflare Pages Edit](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/) для відповідного акаунта |
| `CLOUDFLARE_ACCOUNT_ID` | Акаунт чинного проєкту Pages |
| `TELEGRAM_DATABASE_ID` | Очікуваний ідентифікатор бази D1 для перевірки прив’язки |

`tools/deploy.sh` бере файли з поточного коміту, отримує конфігурацію наявного проєкту Pages у тимчасовий каталог і перевіряє прив’язку бази та налаштування CRM. До збірки додається [ідентифікатор опублікованого коміту](https://stiikyi-krok.pages.dev/revision.txt). Після публікації `node tools/check-live.mjs` звіряє його з `git rev-parse HEAD` і перевіряє сторінку, скрипти, стилі, PDF та API. Міграції й налаштування вебхука не виконуються під час публікації.

## Telegram CRM

Схема D1 у `tools/telegram.sql`. База підключена до Pages як `TELEGRAM_DB`. Команда CRM у приватних чатах відкриває звернення, змінює статуси та позначає оплату вручну. Агреговані лічильники вмикає `CRM_STATS`. Контакти відокремлені від відповідей на опитування.

Токен бота `TELEGRAM_BOT_TOKEN` і налаштування hCaptcha з історичними назвами `TURNSTILE_SITE_KEY` та `TURNSTILE_SECRET_KEY` зберігаються в Cloudflare. Прийом заявок залежить від `CALLBACK_ENABLED`, двох прив’язаних чатів і налаштувань hCaptcha. Для нової порожньої бази можна створити одноразові запрошення через `node tools/telegram-invites.mjs`. Файли запрошень приватні. Не імпортуйте початкові запрошення повторно в робочу базу.
