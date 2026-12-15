# «Радио ёлка» — бэкенд

Принимает новогодние поздравления с фото для страницы `/demo/radio-elka/`. Поздравление проверяется
(длина, цвет, никаких ссылок, телефонов, @-ников и мата, фото — квадратный JPEG/PNG/WEBP до 500 КБ),
сохраняется и по умолчанию ждёт модерации. После одобрения шарик появляется на ёлке у всех.
Только стандартная библиотека Python 3.10+, без зависимостей.

| Файл | Что это |
|---|---|
| `elka_service.py` | HTTP-сервис на 127.0.0.1:8788 (API, админка, Telegram) |
| `elka_check.py` | проверки: очистка текста, ссылки/телефоны, фильтр мата, разбор картинок |
| `test_elka.py` | тесты: `python3 -m unittest -v` в этой папке |
| `lemnity-elka.service` | unit для systemd |
| `nginx-elka.conf` | location'ы для nginx |

## API

- `GET /api/elka/wishes?limit=300` (1..500) → `{"total": N, "wishes": [{id, name, text, color, photo, created}]}` —
  одобренные, новые первыми, кэш 10 с.
- `POST /api/elka/wish` `{"name","text","color","photo":"data:image/jpeg;base64,…","elapsed","website"}` →
  `{"ok":true,"id","status":"pending"|"approved","wish":{…}}`; ошибки — `{"ok":false,"error","message"}`
  с кодами 400 / 403 / 413 / 429 / 503. Пока поздравление на проверке, `wish.photo` пустое (публичного фото ещё нет).
- `GET /api/elka/health` → `{"ok":true}`.
- `GET /api/elka/admin?key=…` — модерация.
- Фото одобренных отдаёт nginx: `/elka-photos/<id>.jpg` (или `.png`/`.webp`, если прислали такой формат).

## Переменные окружения (`/etc/lemnity-elka.env`)

| Переменная | По умолчанию | Смысл |
|---|---|---|
| `ELKA_ADMIN_KEY` | — | ключ админки; без него админка выключена (404). Длинная случайная строка: `openssl rand -hex 24` |
| `ELKA_PREMODERATION` | `1` | `1` — новые ждут проверки, `0` — сразу на ёлку |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | — | те же, что у lead: куда слать фото новых поздравлений |
| `ELKA_TELEGRAM_THREAD_ID` | `TELEGRAM_THREAD_ID` | тема в группе с темами |
| `ELKA_PUBLIC_URL` | `https://lemmus.studio` | адрес сайта для ссылки на модерацию в Telegram |
| `ELKA_PORT` | `8788` | порт на 127.0.0.1 |
| `ELKA_DATA` | `/var/lib/lemnity-elka` | `elka.sqlite3`, `photos/` (все фото), `public/` (только одобренные) |
| `ELKA_IP_LIMIT` | `3` | поздравлений с одного адреса за 10 минут |
| `ELKA_GLOBAL_LIMIT` | `60` | поздравлений в минуту на всех |
| `ALLOWED_ORIGINS` | lemmus.studio, www, lemnity.github.io, localhost:3100, 127.0.0.1:8765 | CORS, через запятую |

В Telegram уходит ссылка на админку **с ключом**: группа должна быть закрытой. IP посетителей не пишутся
ни в журнал, ни в базу — только держатся в памяти для ограничения частоты.

## Установка на сервер

```sh
# 1. Пользователь сервиса (один раз). Не DynamicUser: иначе nginx не сможет читать фото, см. комментарий в unit.
sudo useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin lemnity-elka

# 2. Код
sudo mkdir -p /opt/lemnity-elka
sudo cp elka_service.py elka_check.py /opt/lemnity-elka/

# 3. Настройки
sudo install -m 600 -o root -g root /dev/null /etc/lemnity-elka.env
sudoedit /etc/lemnity-elka.env   # ELKA_ADMIN_KEY=…, TELEGRAM_BOT_TOKEN=…, TELEGRAM_CHAT_ID=…

# 4. systemd
sudo cp lemnity-elka.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now lemnity-elka
curl -s http://127.0.0.1:8788/api/elka/health

# 5. nginx: зона в conf.d, location'ы из nginx-elka.conf — в server {} сайта
echo 'limit_req_zone $binary_remote_addr zone=elka:10m rate=10r/m;' | sudo tee /etc/nginx/conf.d/lemnity-elka-zone.conf
sudo nginx -t && sudo systemctl reload nginx
curl -s https://lemmus.studio/api/elka/health
```

Обновление кода: скопировать два `.py` в `/opt/lemnity-elka/` и `sudo systemctl restart lemnity-elka`.
Журнал: `journalctl -u lemnity-elka -f`.

## Модерация

Откройте `https://lemmus.studio/api/elka/admin?key=<ELKA_ADMIN_KEY>` (ссылка приходит и в Telegram с каждым
новым поздравлением). Вкладки «На проверке / Одобренные / Отклонённые»:

- **Одобрить** — шарик появляется на ёлке (в течение 10 секунд у всех), фото становится публичным;
- **Отклонить** — убирается с ёлки, фото перестаёт быть доступным по публичной ссылке; можно одобрить позже;
- **Удалить** — запись и фото удаляются насовсем;
- **Одобрить все** — всё, что ждёт проверки, сразу на ёлку.

Чтобы отключить премодерацию (например, в прямом эфире с ведущим у экрана админки): `ELKA_PREMODERATION=0`
и `sudo systemctl restart lemnity-elka`. Мат и ссылки отсекаются автоматически в любом режиме.
