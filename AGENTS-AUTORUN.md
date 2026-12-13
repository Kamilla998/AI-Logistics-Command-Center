# Автономные AI-сотрудники: настройка за 5 минут

Сотрудники запускаются сами по будням в 12:00 UTC (7:00 утра в Нью-Йорке зимой), читают `data/operations.json`, пишут результаты в `data/agents-run.json`, а сайт их показывает. Моя помощь не нужна. Ничего не отправляется наружу: только черновики.

## 1. Загрузите файлы в репозиторий
Add file → Upload files, перетащите: `index.html`, `app.js`, `styles.css`, папки `data`, `scripts`, `.github`. Commit changes.

Если папка `.github` не загрузилась: Add file → Create new file, имя `.github/workflows/agents.yml`, вставьте содержимое файла.

## 2. Добавьте ключ API (один из двух)
Settings → Secrets and variables → Actions → New repository secret:
- `ANTHROPIC_API_KEY` или `OPENAI_API_KEY`

Ключ создаётся в кабинете разработчика у выбранного провайдера. Никому его не присылайте и не вставляйте в файлы.

## 3. Разрешите Actions коммитить
Settings → Actions → General → Workflow permissions → **Read and write permissions** → Save.

## 4. Первый запуск
Actions → «AI employees daily run» → Run workflow. Через 2–3 минуты в репозитории появится `data/agents-run.json`, а через минуту сайт покажет статус ACTIVE у всех восьми и отчёт в Daily reports.

## Свои данные
Замените `data/operations.json` настоящими грузами и водителями (тот же формат). Сотрудники будут работать по ним.

## Настройки
- Модель: Settings → Variables → `AGENT_MODEL`.
- Время: строка `cron` в `.github/workflows/agents.yml`.
- Задачи сотрудников: массив `EMPLOYEES` в `scripts/run-agents.mjs`.
- Стоимость: 8 запросов в день, обычно центы.
