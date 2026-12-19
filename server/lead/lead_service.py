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

Чат с ИИ-ассистентом «Леммус» (бриф → КП): POST /api/brief, /api/brief/kp, /api/brief/file и GET /kp/<id>,
см. brief.py; ключ RouterAI — ROUTERAI_TOKEN в том же /etc/lemnity-lead.env.

GET /api/geo — город посетителя по IP для ссылки «Сайты в …» в подвале: {"city": "Moscow", "country": "RU"}.
База — DB-IP IP to City Lite (CC BY 4.0) в GEO_DB, обновляется раз в месяц. IP не пишется в журнал и не хранится.
Без базы (нет файла или пакета python3-maxminddb) отвечает пустым городом.
"""

import html
import json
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
BRIEF_MAX_BODY = 256 * 1024
FILE_MAX_BODY = 6 * 1024 * 1024
LIMITS = {"name": 120, "contact": 160, "topic": 80, "message": 4000, "lang": 8, "page": 300, "source": 400}
# Не больше 5 заявок с одного адреса за 10 минут.
RATE_WINDOW = 600
RATE_MAX = 5
_hits: dict[str, deque] = defaultdict(deque)
# Лимиты чата: реплики (бриф обычно 10–20 сообщений), КП (дорого — модель с поиском) и файлы.
BRIEF_LIMITS = {"chat": (600, 40), "kp": (3600, 4), "file": (600, 6)}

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
        if path == "/api/brief":
            return self._brief_chat()
        if path == "/api/brief/kp":
            return self._brief_kp()
        if path == "/api/brief/file":
            return self._brief_file()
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

    # ───────────── ИИ-ассистент: бриф → КП (brief.py) ─────────────

    def _brief_ready(self, bucket: str) -> bool:
        if not brief.ROUTER_TOKEN:
            self._reply(503, {"ok": False, "error": "not_configured"})
            return False
        if rate_limited(self._ip(), bucket):
            self._reply(429, {"ok": False, "error": "rate"})
            return False
        return True

    def _brief_chat(self):
        data = self._read_json(BRIEF_MAX_BODY)
        if data is None:
            return
        if str(data.get("website", "")).strip():
            return self._reply(200, {"ok": True, "reply": "", "brief": None})
        messages = brief.clean_messages(data.get("messages"))
        if messages is None:
            return self._reply(422, {"ok": False, "error": "invalid"})
        if not self._brief_ready("chat"):
            return
        lang = str(data.get("lang", "ru"))[:4]
        try:
            res = brief.chat_reply(messages, lang, geo_lookup(self._ip()))
        except Exception as exc:
            print(f"brief chat error: {exc}", flush=True)
            return self._reply(502, {"ok": False, "error": "model"})
        return self._reply(200, {"ok": True, **res})

    def _brief_kp(self):
        data = self._read_json(BRIEF_MAX_BODY)
        if data is None:
            return
        info = brief.clean_brief(data.get("brief"))
        if info is None:
            return self._reply(422, {"ok": False, "error": "invalid"})
        # КП — тоже платная цель в Директе: без настоящего контакта не готовим.
        if not contact_ok(info.get("contact", "")):
            return self._reply(422, {"ok": False, "error": "contact"})
        if not self._brief_ready("kp"):
            return
        lang = str(data.get("lang", "ru"))[:4]
        geo = geo_lookup(self._ip())
        try:
            result = brief.make_kp(info, lang, geo)
        except Exception as exc:
            print(f"brief kp error: {exc}", flush=True)
            return self._reply(502, {"ok": False, "error": "model"})
        if TOKEN and CHAT_ID:
            page = str(data.get("page", ""))[:300]
            source = str(data.get("source", ""))[:300]
            send_to_telegram(brief.telegram_text(info, result, geo, page, source))
        kp = result["kp"]
        return self._reply(
            200,
            {
                "ok": True,
                "url": result["url"],
                "title": str(kp.get("title", "")),
                "total": f"{brief.money(kp.get('total_min'), str(kp.get('currency_sign') or '₽'))} – "
                f"{brief.money(kp.get('total_max'), str(kp.get('currency_sign') or '₽'))}",
                "duration": str(kp.get("duration", "")),
            },
        )

    def _brief_file(self):
        data = self._read_json(FILE_MAX_BODY)
        if data is None:
            return
        if rate_limited(self._ip(), "file"):
            return self._reply(429, {"ok": False, "error": "rate"})
        try:
            text = brief.extract_text(str(data.get("name", ""))[:200], str(data.get("data", "")))
        except Exception as exc:
            return self._reply(422, {"ok": False, "error": str(exc) if str(exc) in ("size", "pdf", "type") else "read"})
        text = "\n".join(line.rstrip() for line in text.splitlines())
        text = "\n".join(p for p in text.split("\n\n\n") if p.strip()).strip()
        if not text:
            return self._reply(422, {"ok": False, "error": "empty"})
        return self._reply(200, {"ok": True, "text": text[:20000], "cut": len(text) > 20000})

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
        f"lead service on {HOST}:{PORT}, telegram={bool(TOKEN and CHAT_ID)}, brief={bool(brief.ROUTER_TOKEN)}",
        flush=True,
    )
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
