#!/usr/bin/env python3
"""
Приёмник заявок с формы «Обсудим проект» (lemmus.studio) — пересылает их в группу Telegram.

Сайт статический, поэтому токен бота нельзя держать в браузере: форма отправляет заявку сюда,
сервис проверяет её и шлёт сообщение через Bot API. Только стандартная библиотека Python.

Слушает 127.0.0.1:8787, наружу выходит через nginx: location /api/lead (см. nginx-lead.conf).
Настройки — переменные окружения из /etc/lemnity-lead.env (см. lemnity-lead.service):
  TELEGRAM_BOT_TOKEN  токен бота от @BotFather
  TELEGRAM_CHAT_ID    id группы (отрицательное число, у супергрупп начинается с -100)
  TELEGRAM_THREAD_ID  id темы в группе с темами (первое число после id группы в ссылке t.me/c/...), необязательно
  ALLOWED_ORIGINS     через запятую; по умолчанию lemmus.studio, www и GitHub Pages
Каждая заявка дописывается строкой JSON в LEADS_FILE (по умолчанию /var/lib/lemnity-lead/leads.jsonl), даже без
Telegram: так заявки не теряются, пока бот не настроен или Telegram недоступен. Ошибку форма получает, только если
заявку не удалось ни сохранить, ни отправить.

Бриф на проект (окно «Заказать проект» на сайте): POST /api/brief/submit — поля брифа и, по желанию, файл
готового брифа; всё уходит в ту же группу Telegram, без ИИ. GET /kp/<id> по-прежнему отдаёт КП, выданные раньше
ИИ-ассистентом (brief.py), — ссылки у клиентов остаются рабочими.

GET /api/geo — город посетителя по IP для ссылки «Сайты в …» в подвале: {"city": "Moscow", "country": "RU"}.
База — DB-IP IP to City Lite (CC BY 4.0) в GEO_DB, обновляется раз в месяц. IP не пишется в журнал и не хранится.
Без базы (нет файла или пакета python3-maxminddb) отвечает пустым городом.
"""

import base64
import binascii
import html
import json
import uuid
import os
import time
import urllib.error
import urllib.request
from collections import defaultdict, deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import brief
from lead_check import contact_ok, message_ok, name_ok

# Человек заполняет форму дольше 3 секунд; быстрее — бот. Время присылает сайт (поле elapsed, мс).
MIN_FILL_MS = 3000

HOST = "127.0.0.1"
PORT = int(os.environ.get("LEAD_PORT", "8787"))
TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
CHAT_ID = os.environ.get("TELEGRAM_CHAT_ID", "").strip()
THREAD_ID = os.environ.get("TELEGRAM_THREAD_ID", "").strip()
ALLOWED_ORIGINS = {
    o.strip()
    for o in os.environ.get(
        "ALLOWED_ORIGINS",
        "https://lemmus.studio,https://www.lemmus.studio,https://lemnity.github.io",
    ).split(",")
    if o.strip()
}

MAX_BODY = 16 * 1024
FILE_MAX_BODY = 6 * 1024 * 1024
LIMITS = {"name": 120, "contact": 160, "topic": 80, "message": 4000, "lang": 8, "page": 300, "source": 400}
# Не больше 5 заявок с одного адреса за 10 минут.
RATE_WINDOW = 600
RATE_MAX = 5
_hits: dict[str, deque] = defaultdict(deque)
# Бриф: не больше 4 с одного адреса за 10 минут (в нём может быть файл до 4 МБ).
BRIEF_LIMITS = {"brief": (600, 4)}
# Поля брифа из формы (studio-brief.tsx) и их предельная длина; списки — до 20 пунктов по 120 символов.
BRIEF_FIELDS = {
    "name": 120, "contact": 160, "company": 200, "city": 120, "project_type": 120, "goal": 1500,
    "scope": 3000, "integrations": 0, "assets": 0, "references": 600, "deadline": 80, "budget": 80, "notes": 3000,
}
BRIEF_FILE_TYPES = {".pdf", ".docx", ".doc", ".txt", ".md", ".rtf", ".odt", ".pptx", ".xlsx"}
BRIEF_FILE_MAX = 4 * 1024 * 1024

LEADS_FILE = os.environ.get("LEADS_FILE", "/var/lib/lemnity-lead/leads.jsonl")

LANG_FLAG = {"ru": "🇷🇺 RU", "en": "🇬🇧 EN", "tj": "🇹🇯 TJ"}
OPTIONS = ("newsletter", "nda", "call")
# Подписи галочек — дословно как в форме на сайте (studio-i18n.ts, RU.form) и в том же порядке.
# Редакция документов /legal/* (LEGAL_UPDATED в studio-legal.ts): пишется в заявку как подтверждение согласия.
CONSENT_VERSION = "2026-12-20"
CONSENT_LABEL = "Даю согласие на обработку персональных данных на условиях Согласия (lemmus.studio/legal/consent/)"
OPTION_LABELS = {
    "newsletter": "Хочу получать рассылку Студии Леммус: кейсы, новости и полезные материалы — не чаще раза в месяц",
    "nda": "Перед обсуждением деталей нужно подписать NDA",
    "call": "Можно позвонить или написать в мессенджер для уточнения деталей",
}

GEO_DB = os.environ.get("GEO_DB", "/var/lib/lemnity-geo/city.mmdb")
_geo_reader = None


def geo_lookup(ip: str) -> dict:
    """Город и страна по IP; при любой ошибке — пустой ответ, сайт просто оставит город по умолчанию."""
    global _geo_reader
    try:
        if _geo_reader is None:
            import maxminddb

            _geo_reader = maxminddb.open_database(GEO_DB)
        rec = _geo_reader.get(ip) or {}
    except Exception:
        return {"city": "", "country": ""}
    city = (rec.get("city") or {}).get("names", {}).get("en", "")
    country = (rec.get("country") or {}).get("iso_code", "")
    return {"city": city, "country": country}


def rate_limited(ip: str, bucket: str = "lead") -> bool:
    window, limit = BRIEF_LIMITS.get(bucket, (RATE_WINDOW, RATE_MAX))
    now = time.monotonic()
    q = _hits[f"{bucket}:{ip}"]
    while q and now - q[0] > window:
        q.popleft()
    if len(q) >= limit:
        return True
    q.append(now)
    return False


def format_lead(lead: dict) -> str:
    e = lambda key: html.escape(lead.get(key, ""))
    lang = LANG_FLAG.get(lead.get("lang", ""), e("lang") or "—")
    # Поля и галочки идут в том же порядке и с теми же подписями, что в форме на сайте.
    # Согласие обязательно: без него заявку не принимаем, поэтому оно всегда отмечено.
    mark = lambda on: "✅" if on else "⬜"
    lines = [
        "<b>🔔 Леммус студия — новая заявка с сайта</b> #леммус",
        "",
        f"<b>Что нужно:</b> {e('topic')}",
        f"<b>Имя:</b> {e('name')}",
        f"<b>Телефон, email или Telegram:</b> {e('contact')}",
        f"<b>Сообщение:</b> {e('message')}",
        "",
        f"{mark(True)} {CONSENT_LABEL}",
        *(f"{mark(lead.get(key))} {label}" for key, label in OPTION_LABELS.items()),
        "",
        f"<b>Язык сайта:</b> {lang}",
    ]
    if lead.get("source"):
        # UTM-метки и yclid из рекламы: видно, какая кампания и какой запрос привели клиента.
        lines.append(f"<b>📣 Реклама:</b> {e('source')}")
    if lead.get("page"):
        lines.append(f"<b>Страница:</b> <i>{e('page')}</i>")
    return "\n".join(lines)


def save_lead(lead: dict) -> bool:
    """Дописывает заявку в LEADS_FILE (без IP). False — если записать не удалось."""
    try:
        os.makedirs(os.path.dirname(LEADS_FILE), exist_ok=True)
        with open(LEADS_FILE, "a", encoding="utf-8") as fh:
            # Подтверждение согласия (152-ФЗ, ст. 9 ч. 3 — доказать согласие обязан оператор): текст и редакция,
            # на которые человек поставил галочку. Заявка без согласия сюда не доходит: её отклоняет обработчик POST /api/lead.
            record = {"at": time.strftime("%Y-%m-%d %H:%M:%S"), **lead,
                      "consent": {"text": CONSENT_LABEL, "version": CONSENT_VERSION}}
            if lead.get("newsletter"):
                record["newsletter_consent"] = {"text": OPTION_LABELS["newsletter"], "version": CONSENT_VERSION}
            fh.write(json.dumps(record, ensure_ascii=False) + "\n")
        return True
    except OSError as exc:
        print(f"lead save error: {exc}", flush=True)
        return False


def send_to_telegram(text: str) -> bool:
    payload = {"chat_id": CHAT_ID, "text": text, "parse_mode": "HTML", "disable_web_page_preview": True}
    if THREAD_ID.isdigit():
        payload["message_thread_id"] = int(THREAD_ID)
    body = json.dumps(payload).encode()
    req = urllib.request.Request(
        f"https://api.telegram.org/bot{TOKEN}/sendMessage",
        data=body,
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.load(resp).get("ok") is True
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        print(f"telegram error: {exc}", flush=True)
        return False


def format_brief(info: dict, meta: dict, file_name: str) -> str:
    """Бриф для группы Telegram: поля в порядке формы, пустые пропускаем. Telegram принимает до 4096 символов."""
    rows = [
        ("Имя", "name"), ("Контакт", "contact"), ("Компания и сфера", "company"), ("Город или страна", "city"),
        ("Что нужно сделать", "project_type"), ("Цель и аудитория", "goal"), ("Объём и функции", "scope"),
        ("Что подключить", "integrations"), ("Что уже есть", "assets"), ("Сайты, которые нравятся", "references"),
        ("Запуск", "deadline"), ("Бюджет", "budget"), ("Ещё важно", "notes"),
    ]
    lang = LANG_FLAG.get(meta.get("lang", ""), html.escape(meta.get("lang", "")) or "—")

    def render(cap: int | None) -> str:
        def e(v) -> str:
            v = v if isinstance(v, str) else ", ".join(v)
            return html.escape(v if cap is None or len(v) <= cap else v[:cap] + "…")

        lines = ["<b>📝 Леммус студия — бриф на проект</b> #леммус #бриф", ""]
        lines += [f"<b>{label}:</b> {e(info[key])}" for label, key in rows if info.get(key)]
        if file_name:
            lines.append(f"<b>Файл брифа:</b> {html.escape(file_name)} (следующим сообщением)")
        lines += ["", f"✅ {CONSENT_LABEL}", "", f"<b>Язык сайта:</b> {lang}"]
        if meta.get("source"):
            lines.append(f"<b>📣 Реклама:</b> {html.escape(meta['source'])}")
        if meta.get("page"):
            lines.append(f"<b>Страница:</b> <i>{html.escape(meta['page'])}</i>")
        return "\n".join(lines)

    # Длинные ответы укорачиваем по полям, а не в конце текста: так не рвётся HTML-разметка. Полный бриф — в leads.jsonl.
    for cap in (None, 800, 400, 200, 100):
        text = render(cap)
        if len(text) <= 4000:
            return text
    return text


def send_document(name: str, data: bytes, caption: str) -> bool:
    """Файл брифа в ту же группу (sendDocument, multipart/form-data)."""
    boundary = uuid.uuid4().hex
    fields = {"chat_id": CHAT_ID, "caption": caption[:1000]}
    if THREAD_ID.isdigit():
        fields["message_thread_id"] = THREAD_ID
    parts = []
    for key, value in fields.items():
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n'.encode())
    safe = name.replace('"', "'")
    parts.append(
        f'--{boundary}\r\nContent-Disposition: form-data; name="document"; filename="{safe}"\r\n'
        f"Content-Type: application/octet-stream\r\n\r\n".encode()
        + data
        + b"\r\n"
    )
    parts.append(f"--{boundary}--\r\n".encode())
    req = urllib.request.Request(
        f"https://api.telegram.org/bot{TOKEN}/sendDocument",
        data=b"".join(parts),
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.load(resp).get("ok") is True
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        print(f"telegram document error: {exc}", flush=True)
        return False


class Handler(BaseHTTPRequestHandler):
    server_version = "lemnity-lead"

    def log_message(self, fmt, *args):  # без IP и тела заявки в журнале
        print(f"{self.command} {self.path} -> {args[1] if len(args) > 1 else ''}", flush=True)

    def _cors(self):
        origin = self.headers.get("Origin", "")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Max-Age", "86400")

    def _reply(self, status: int, payload: dict):
        data = json.dumps(payload).encode()
        self.send_response(status)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _cors_get(self):
        origin = self.headers.get("Origin", "")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def _read_json(self, limit: int):
        """Тело запроса как dict или None (ответ с ошибкой уже отправлен)."""
        origin = self.headers.get("Origin", "")
        if origin and origin not in ALLOWED_ORIGINS:
            self._reply(403, {"ok": False, "error": "origin"})
            return None
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > limit:
            self._reply(413, {"ok": False, "error": "size"})
            return None
        try:
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict):
                raise ValueError
        except ValueError:
            self._reply(400, {"ok": False, "error": "json"})
            return None
        return data

    def _ip(self) -> str:
        return self.headers.get("X-Real-IP") or self.client_address[0]

    def do_POST(self):
        path = self.path.split("?")[0].rstrip("/")
        if path == "/api/brief/submit":
            return self._brief_submit()
        if path != "/api/lead":
            return self._reply(404, {"ok": False, "error": "not_found"})
        data = self._read_json(MAX_BODY)
        if data is None:
            return

        # Ловушка для ботов: скрытое поле, человек его не видит и не заполняет. Боту отвечаем «ок»,
        # но с goal=false: сайт не отправит цель в Метрику, и Директ не спишет деньги за бота.
        if str(data.get("website", "")).strip():
            return self._reply(200, {"ok": True, "goal": False})
        elapsed = data.get("elapsed")
        if isinstance(elapsed, (int, float)) and elapsed < MIN_FILL_MS:
            return self._reply(422, {"ok": False, "error": "bot"})

        lead = {k: str(data.get(k, "")).strip()[:n] for k, n in LIMITS.items()}
        # Мусор (9999999999, test@test.ru, «asd») отклоняем: цель «Заявка» не сработает, оплаты не будет.
        if not name_ok(lead["name"]):
            return self._reply(422, {"ok": False, "error": "name"})
        if not contact_ok(lead["contact"]):
            return self._reply(422, {"ok": False, "error": "contact"})
        if not message_ok(lead["message"]):
            return self._reply(422, {"ok": False, "error": "message"})
        # Без согласия на обработку персональных данных заявку не принимаем (152-ФЗ).
        if data.get("consent") is not True:
            return self._reply(422, {"ok": False, "error": "consent"})
        lead.update({k: data.get(k) is True for k in OPTIONS})

        ip = self._ip()
        if rate_limited(ip):
            return self._reply(429, {"ok": False, "error": "rate"})
        saved = save_lead(lead)
        sent = bool(TOKEN and CHAT_ID) and send_to_telegram(format_lead(lead))
        if not saved and not sent:
            return self._reply(502, {"ok": False, "error": "store"})
        return self._reply(200, {"ok": True})

    # ───────────── Бриф на проект: форма в окне «Заказать проект» → Telegram ─────────────

    def _brief_submit(self):
        data = self._read_json(FILE_MAX_BODY)
        if data is None:
            return
        # Ловушка для ботов и слишком быстрое заполнение — как у обычной заявки.
        if str(data.get("website", "")).strip():
            return self._reply(200, {"ok": True, "goal": False})
        elapsed = data.get("elapsed")
        if isinstance(elapsed, (int, float)) and elapsed < MIN_FILL_MS:
            return self._reply(422, {"ok": False, "error": "bot"})

        raw = data.get("brief")
        if not isinstance(raw, dict):
            return self._reply(422, {"ok": False, "error": "invalid"})
        info = {}
        for key, limit in BRIEF_FIELDS.items():
            value = raw.get(key, "")
            if isinstance(value, list):
                info[key] = [str(x).strip()[:120] for x in value[:20] if str(x).strip()]
            else:
                info[key] = str(value).strip()[:limit]
        if not name_ok(info["name"]):
            return self._reply(422, {"ok": False, "error": "name"})
        if not contact_ok(info["contact"]):
            return self._reply(422, {"ok": False, "error": "contact"})
        # Без согласия на обработку персональных данных бриф не принимаем (152-ФЗ).
        if data.get("consent") is not True:
            return self._reply(422, {"ok": False, "error": "consent"})

        file_name, file_bytes = "", b""
        upload = data.get("file")
        if isinstance(upload, dict) and upload.get("data"):
            file_name = os.path.basename(str(upload.get("name", "brief")))[:120] or "brief"
            if os.path.splitext(file_name)[1].lower() not in BRIEF_FILE_TYPES:
                return self._reply(422, {"ok": False, "error": "file"})
            try:
                file_bytes = base64.b64decode(str(upload["data"]), validate=True)
            except (ValueError, binascii.Error):
                return self._reply(422, {"ok": False, "error": "file"})
            if len(file_bytes) > BRIEF_FILE_MAX:
                return self._reply(413, {"ok": False, "error": "size"})
        if not info["project_type"] and not file_bytes:
            return self._reply(422, {"ok": False, "error": "project"})

        if rate_limited(self._ip(), "brief"):
            return self._reply(429, {"ok": False, "error": "rate"})

        meta = {k: str(data.get(k, "")).strip()[:LIMITS[k]] for k in ("lang", "page", "source")}
        record = {"kind": "brief", **info, **meta, "file": file_name}
        saved = save_lead(record)
        sent = False
        if TOKEN and CHAT_ID:
            sent = send_to_telegram(format_brief(info, meta, file_name))
            if file_bytes:
                send_document(file_name, file_bytes, f"Бриф файлом от {info['name']}")
        if not saved and not sent:
            return self._reply(502, {"ok": False, "error": "store"})
        return self._reply(200, {"ok": True})

    def do_GET(self):
        if self.path.startswith("/kp/"):
            page = brief.read_kp(self.path.split("?")[0][4:].strip("/"))
            if page is None:
                return self._reply(404, {"ok": False, "error": "not_found"})
            body = page.encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "private, max-age=600")
            self.send_header("X-Robots-Tag", "noindex, nofollow")
            self.end_headers()
            self.wfile.write(body)
            return
        if self.path.split("?")[0].rstrip("/") == "/api/geo":
            data = json.dumps(geo_lookup(self._ip())).encode()
            self.send_response(200)
            self._cors_get()
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "private, max-age=3600")
            self.end_headers()
            self.wfile.write(data)
            return
        if self.path.rstrip("/") == "/api/lead/health":
            return self._reply(200, {"ok": True, "configured": bool(TOKEN and CHAT_ID)})
        return self._reply(404, {"ok": False, "error": "not_found"})


if __name__ == "__main__":
    print(
        f"lead service on {HOST}:{PORT}, telegram={bool(TOKEN and CHAT_ID)}",
        flush=True,
    )
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
