# Как оживить AI-сотрудников в Northstar

## Как это устроено

Агенты из [markfulton/ai-employees](https://github.com/markfulton/ai-employees) — это не код внутри сайта. Каждый агент — папка на **вашем компьютере** с инструкциями и расписанием. Claude Code запускает его рутины в нужное время. Агенты пишут результаты в обычные файлы: журнал запусков `runlog.jsonl`, утренний бриф `brief-latest.md`, отчёт о здоровье всей команды `fleet/fleet.json`.

Сайт на GitHub Pages только **показывает** их состояние:

```
ваш компьютер                                 GitHub Pages
┌──────────────────────────────┐            ┌──────────────────────────┐
│ D:\AgentOps\                 │            │ дашборд Northstar        │
│   chief-of-staff\  ──┐       │  sync +    │  • AI employees: статусы │
│   sales-employee\  ──┼─► tools/sync-agents.mjs ─► data/agents.json   │
│   ...              ──┘       │  git push  │  • Daily reports: бриф   │
└──────────────────────────────┘            └──────────────────────────┘
```

Агенты никогда не выполняют действий с сайта. Всё, что они отправляют, публикуют или на что тратят деньги, остаётся в виде черновика до вашего последнего клика (правило фреймворка).

## 0. Что нужно заранее

- Node.js 18 или новее (`node --version`).
- Claude Code с входом в аккаунт Claude Pro или Max (`claude auth status` → `loggedIn: true`). Агенты расходуют лимиты подписки.
- Браузер, в котором вы **сами** вошли в аккаунты, которые агент должен читать (почта, соцсети, рекламный кабинет). Агенты никогда не вводят пароли.
- Компьютер, который не спит во время расписания (в Claude Desktop: Settings → Keep computer awake).

## 1. Наймите агентов

Папка не должна лежать в OneDrive, Dropbox, Google Drive или iCloud.

Windows:
```
npx ai-employees hire sales-employee --to D:\AgentOps\sales-employee
npx ai-employees hire customer-satisfaction-employee --to D:\AgentOps\customer-satisfaction-employee
npx ai-employees hire chief-of-staff --to D:\AgentOps\chief-of-staff
```
macOS: `--to ~/AgentOps/sales-employee` и т. д.

Остальные: `gtm-engineer`, `seo-employee`, `web-dev-employee`, `social-media-employee`, `ad-manager-employee`.

> Совет: начните с 1–2 агентов, полезных именно логистике (Sales — поиск грузоотправителей и брокеров, Customer Satisfaction — обращения клиентов). **Chief of Staff ставьте последним**: на первом запуске он находит всех установленных агентов на компьютере и потом следит за ними.

## 2. Установите каждого агента

1. Откройте Claude Code в папке агента (Desktop: открыть папку → Trust; терминал: `cd D:\AgentOps\sales-employee` и `claude`).
2. Скажите: **«install the Sales Employee from this folder»**.
3. Подождите: первая установка идёт около часа. Агент сам изучит ваш бизнес по публичному сайту, настроит стратегию и зарегистрирует расписание (Claude Desktop → Routines → Local). На каждой задаче один раз нажмите Run now → Always allow.

Если сессия оборвалась, откройте новую в той же папке и повторите фразу — установка продолжится с места остановки.

## 3. Загрузите обновлённый сайт на GitHub

Замените в репозитории `AI-Logistics-Command-Center` файлы `index.html`, `app.js`, `styles.css` и добавьте папку `tools/` (там `sync-agents.mjs` и `sync-agents.cmd.example`) и этот файл.

Пока данных нет, сайт выглядит как раньше: все 8 агентов в статусе NOT INSTALLED.

## 4. Склонируйте сайт на компьютер с агентами

```
git clone https://github.com/Kamilla998/AI-Logistics-Command-Center D:\AgentOps\site
```
Сделайте один пробный `git push`, чтобы Windows запомнил вход в GitHub.

## 5. Первая синхронизация

```
cd D:\AgentOps\site
node tools/sync-agents.mjs --root D:\AgentOps --push
```

Скрипт читает папки агентов **только на чтение**, пишет `data/agents.json` и отправляет его на GitHub. Через 1–2 минуты на сайте:

- **AI employees** — у каждого агента статус ACTIVE / NEEDS YOU / PAUSED / INSTALLED / NOT INSTALLED, цветные точки по рутинам (наведите мышь, чтобы увидеть подробности) и время последнего запуска;
- оранжевая плашка с открытыми неисправностями, которые нашёл Chief of Staff;
- в боковой панели — «5/8 connected» и время последней синхронизации.

Чтобы утренний бриф Chief of Staff появлялся в **Daily reports**, добавьте `--include-brief`:
```
node tools/sync-agents.mjs --root D:\AgentOps --include-brief --push
```
⚠️ GitHub Pages — **публичный** сайт. Без этого флага публикуются только названия рутин, статусы и даты. С флагом публикуется и текст брифа; пути, почты и телефоны скрипт вырезает, но перечитайте пару брифов, прежде чем включать флаг навсегда.

Проверка без записи: `node tools/sync-agents.mjs --root D:\AgentOps --dry-run`.

## 6. Автоматическая синхронизация

Chief of Staff пишет бриф в 07:15 и отчёт о неисправностях в 14:30 по будням. Синхронизируйте после них.

**Windows (Планировщик заданий):**
1. Скопируйте `tools\sync-agents.cmd.example` в `tools\sync-agents.cmd`, поправьте пути.
2. Выполните:
```
schtasks /Create /TN "Northstar agents sync AM" /SC WEEKLY /D MON,TUE,WED,THU,FRI /ST 07:45 /TR "D:\AgentOps\site\tools\sync-agents.cmd"
schtasks /Create /TN "Northstar agents sync PM" /SC WEEKLY /D MON,TUE,WED,THU,FRI /ST 15:15 /TR "D:\AgentOps\site\tools\sync-agents.cmd"
```

**macOS / Linux (cron):** `crontab -e`, затем
```
45 7,15 * * 1-5 cd ~/AgentOps/site && /usr/local/bin/node tools/sync-agents.mjs --root ~/AgentOps --push >> tools/sync.log 2>&1
```

Если синхронизации не было больше двух дней, сайт покажет SYNC STALE.

## 7. Управление агентами

Сайт только показывает статус. Управление — через файлы в папке агента:

| Что нужно | Как |
|---|---|
| Остановить всех рутин агента | создать пустой файл `PAUSED` в его папке |
| Остановить одну рутину | вписать её id в `PAUSED` |
| Разрешить агенту действовать самому (например, отправлять письма) | добавить строку в `RELEASES.md` с вашими условиями |
| Поправить поведение | дописать строку с датой в раздел `## Corrections` нужного файла |
| Изменить время | `SCHEDULE.md` |

## Про папку backend/

`backend/main.py` (FastAPI + OpenAI) — отдельный чат с «Chief of Staff» через API. Для этой схемы он не нужен: настоящие агенты работают через Claude Code у вас на компьютере. Ключи API никогда не кладите в `app.js` или в репозиторий.
