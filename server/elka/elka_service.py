#!/usr/bin/env python3
"""
«Радио ёлка» — приём новогодних поздравлений с фото для 3D-ёлки (lemmus.studio/demo/radio-elka/).

Человек пишет поздравление, загружает фото (страница уже обрезала его в квадрат 512×512) и выбирает цвет шарика.
Сервис проверяет поздравление (elka_check.py), сохраняет его и фото, по умолчанию ставит на премодерацию
и шлёт фото с подписью в Telegram. Модератор одобряет в простой админке — шарик появляется на ёлке у всех.
Только стандартная библиотека Python 3.10+.

Слушает 127.0.0.1:8788, наружу выходит через nginx (см. nginx-elka.conf):
  GET  /api/elka/wishes?limit=300        одобренные поздравления, новые первыми (кэш 10 с)
  POST /api/elka/wish                    новое поздравление (JSON)
  GET  /api/elka/health                  {"ok": true}
  GET  /api/elka/admin?key=…             админка модерации (HTML)
  GET  /api/elka/admin/photo/<id>?key=…  фото любого статуса для админки
  POST /api/elka/admin/decide            одобрить / отклонить / удалить / одобрить все (форма админки)
  GET  /elka-photos/<id>.<ext>           одобренные фото — на проде их отдаёт nginx из ELKA_DATA/public,
                                         сервис отвечает на этот путь для локальной проверки и как запасной вариант.

Настройки — переменные окружения из /etc/lemnity-elka.env (см. lemnity-elka.service и README.md):
  ELKA_PORT            порт (8788)
  ELKA_DATA            папка данных (/var/lib/lemnity-elka): elka.sqlite3, photos/, public/
  ELKA_PREMODERATION   1 — новые поздравления ждут проверки (по умолчанию), 0 — сразу на ёлку
  ELKA_ADMIN_KEY       ключ админки; без него админка выключена (404)
  ELKA_PUBLIC_URL      адрес сайта для ссылки на админку в Telegram (https://lemmus.studio)
  ELKA_IP_LIMIT        поздравлений с одного IP за 10 минут (3)
  ELKA_GLOBAL_LIMIT    поздравлений в минуту на весь сервис (60)
  TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, TELEGRAM_THREAD_ID (или ELKA_TELEGRAM_THREAD_ID) — как у lead.
  ALLOWED_ORIGINS      через запятую.
IP посетителя используется только в памяти для ограничения частоты: не пишется ни в журнал, ни в базу.
"""

import hmac
import html
import json
import os
import re
import secrets
import shutil
import sqlite3
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict, deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from elka_check import COLORS, CheckError, validate_wish

HOST = "127.0.0.1"
MAX_BODY = 700 * 1024
ADMIN_MAX_BODY = 8 * 1024
CACHE_TTL = 10
LIMIT_DEFAULT, LIMIT_MAX = 300, 500
ID_RE = re.compile(r"^[0-9a-f]{10}$")
PHOTO_NAME_RE = re.compile(r"^([0-9a-f]{10})\.(jpg|png|webp)$")
MIME = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp"}
STATUSES = ("pending", "approved", "rejected")
TAB_TITLES = {"pending": "На проверке", "approved": "Одобренные", "rejected": "Отклонённые"}
DEFAULT_ORIGINS = (
    "https://lemmus.studio,https://www.lemmus.studio,https://lemnity.github.io,"
    "http://localhost:3100,http://127.0.0.1:8765"
)


def _env_flag(value: str) -> bool:
    return value.strip().lower() not in ("0", "false", "no", "off", "")


class Config:
    def __init__(self, **over):
        env = os.environ
        self.port = int(over.get("port", env.get("ELKA_PORT", "8788")))
        self.data = over.get("data", env.get("ELKA_DATA", "/var/lib/lemnity-elka"))
        self.premoderation = over.get("premoderation", _env_flag(env.get("ELKA_PREMODERATION", "1")))
        self.admin_key = over.get("admin_key", env.get("ELKA_ADMIN_KEY", "")).strip()
        self.public_url = over.get("public_url", env.get("ELKA_PUBLIC_URL", "https://lemmus.studio")).rstrip("/")
        self.ip_limit = int(over.get("ip_limit", env.get("ELKA_IP_LIMIT", "3")))
        self.ip_window = int(over.get("ip_window", 600))
        self.global_limit = int(over.get("global_limit", env.get("ELKA_GLOBAL_LIMIT", "60")))
        self.global_window = int(over.get("global_window", 60))
        self.tg_token = over.get("tg_token", env.get("TELEGRAM_BOT_TOKEN", "")).strip()
        self.tg_chat = over.get("tg_chat", env.get("TELEGRAM_CHAT_ID", "")).strip()
        self.tg_thread = over.get(
            "tg_thread", (env.get("ELKA_TELEGRAM_THREAD_ID") or env.get("TELEGRAM_THREAD_ID", "")).strip()
        )
        origins = over.get("origins", env.get("ALLOWED_ORIGINS", DEFAULT_ORIGINS))
        self.origins = {o.strip() for o in origins.split(",") if o.strip()}


# ───────────── Хранилище: SQLite + файлы фото ─────────────


class Store:
    """
    elka.sqlite3 — поздравления и статусы; photos/<id>.<ext> — все фото; public/<id>.<ext> — только одобренные
    (жёсткая ссылка на файл из photos/, её отдаёт nginx). Файлы создаются с umask 022, чтобы nginx мог их читать.
    """

    def __init__(self, root: str):
        self.root = root
        self.photos = os.path.join(root, "photos")
        self.public = os.path.join(root, "public")
        os.makedirs(self.photos, exist_ok=True)
        os.makedirs(self.public, exist_ok=True)
        self.lock = threading.Lock()
        self.db = sqlite3.connect(os.path.join(root, "elka.sqlite3"), check_same_thread=False, isolation_level=None)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute(
            """CREATE TABLE IF NOT EXISTS wishes (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                text TEXT NOT NULL,
                color TEXT NOT NULL,
                ext TEXT NOT NULL,
                status TEXT NOT NULL,
                created INTEGER NOT NULL,
                decided INTEGER
            )"""
        )
        self.db.execute("CREATE INDEX IF NOT EXISTS wishes_status ON wishes(status, created)")
        # «Кому» добавлено позже: старые базы дополняем колонкой
        cols = {r[1] for r in self.db.execute("PRAGMA table_info(wishes)")}
        if "recipient" not in cols:
            self.db.execute("ALTER TABLE wishes ADD COLUMN recipient TEXT NOT NULL DEFAULT ''")
        self.sync_public()

    # Файлы

    def photo_path(self, wid: str, ext: str) -> str:
        return os.path.join(self.photos, f"{wid}.{ext}")

    def public_path(self, wid: str, ext: str) -> str:
        return os.path.join(self.public, f"{wid}.{ext}")

    def _publish(self, wid: str, ext: str):
        src, dst = self.photo_path(wid, ext), self.public_path(wid, ext)
        if os.path.exists(dst) or not os.path.exists(src):
            return
        try:
            os.link(src, dst)
        except OSError:
            shutil.copyfile(src, dst)
            os.chmod(dst, 0o644)

    def _unpublish(self, wid: str, ext: str):
        try:
            os.remove(self.public_path(wid, ext))
        except FileNotFoundError:
            pass

    def sync_public(self):
        """public/ ровно соответствует одобренным: чинит последствия сбоя между записью в базу и файлами."""
        with self.lock:
            rows = self.db.execute("SELECT id, ext, status FROM wishes").fetchall()
            approved = set()
            for r in rows:
                if r["status"] == "approved":
                    self._publish(r["id"], r["ext"])
                    approved.add(f"{r['id']}.{r['ext']}")
            for name in os.listdir(self.public):
                if name not in approved:
                    os.remove(os.path.join(self.public, name))

    # Записи

    def add(self, wish: dict, photo: bytes, ext: str, status: str) -> dict:
        with self.lock:
            for _ in range(5):
                wid = secrets.token_hex(5)
                if not self.db.execute("SELECT 1 FROM wishes WHERE id=?", (wid,)).fetchone():
                    break
            path = self.photo_path(wid, ext)
            tmp = path + ".tmp"
            with open(tmp, "wb") as fh:
                fh.write(photo)
            os.replace(tmp, path)
            created = int(time.time())
            try:
                self.db.execute(
                    "INSERT INTO wishes (id, name, recipient, text, color, ext, status, created, decided) VALUES (?,?,?,?,?,?,?,?,?)",
                    (wid, wish["name"], wish.get("to", ""), wish["text"], wish["color"], ext, status, created,
                     created if status == "approved" else None),
                )
            except sqlite3.Error:
                os.remove(path)
                raise
            if status == "approved":
                self._publish(wid, ext)
            return {"id": wid, **wish, "ext": ext, "status": status, "created": created}

    def get(self, wid: str):
        with self.lock:
            row = self.db.execute("SELECT * FROM wishes WHERE id=?", (wid,)).fetchone()
        return dict(row) if row else None

    def list(self, status: str, limit: int) -> list:
        with self.lock:
            rows = self.db.execute(
                "SELECT * FROM wishes WHERE status=? ORDER BY created DESC, rowid DESC LIMIT ?", (status, limit)
            ).fetchall()
        return [dict(r) for r in rows]

    def counts(self) -> dict:
        with self.lock:
            rows = self.db.execute("SELECT status, COUNT(*) AS n FROM wishes GROUP BY status").fetchall()
        out = {s: 0 for s in STATUSES}
        out.update({r["status"]: r["n"] for r in rows})
        return out

    def set_status(self, wid: str, status: str) -> bool:
        with self.lock:
            row = self.db.execute("SELECT ext FROM wishes WHERE id=?", (wid,)).fetchone()
            if not row:
                return False
            self.db.execute("UPDATE wishes SET status=?, decided=? WHERE id=?", (status, int(time.time()), wid))
            if status == "approved":
                self._publish(wid, row["ext"])
            else:
                self._unpublish(wid, row["ext"])
            return True

    def approve_all(self) -> int:
        with self.lock:
            rows = self.db.execute("SELECT id, ext FROM wishes WHERE status='pending'").fetchall()
            now = int(time.time())
            for r in rows:
                self.db.execute("UPDATE wishes SET status='approved', decided=? WHERE id=?", (now, r["id"]))
                self._publish(r["id"], r["ext"])
            return len(rows)

    def delete(self, wid: str) -> bool:
        with self.lock:
            row = self.db.execute("SELECT ext FROM wishes WHERE id=?", (wid,)).fetchone()
            if not row:
                return False
            self.db.execute("DELETE FROM wishes WHERE id=?", (wid,))
            self._unpublish(wid, row["ext"])
            try:
                os.remove(self.photo_path(wid, row["ext"]))
            except FileNotFoundError:
                pass
            return True


def public_wish(row: dict) -> dict:
    """Поздравление в формате контракта (Wish)."""
    return {
        "id": row["id"],
        "name": row["name"],
        "to": row.get("to") or row.get("recipient") or "",
        "text": row["text"],
        "color": row["color"],
        "photo": f"/elka-photos/{row['id']}.{row['ext']}",
        "created": row["created"],
    }


# ───────────── Ограничение частоты ─────────────


class RateLimiter:
    def __init__(self, cfg: Config):
        self.cfg = cfg
        self.lock = threading.Lock()
        self.per_ip: dict = defaultdict(deque)
        self.total: deque = deque()

    @staticmethod
    def _trim(q: deque, now: float, window: int):
        while q and now - q[0] > window:
            q.popleft()

    def check(self, ip: str) -> str:
        """'' — можно; 'rate' — превышен лимит адреса; 'busy' — общий лимит. Учитывает попытку, если можно."""
        now = time.monotonic()
        with self.lock:
            if len(self.per_ip) > 20000:  # чистим забытые адреса, чтобы словарь не рос бесконечно
                for key in [k for k, q in self.per_ip.items() if not q or now - q[-1] > self.cfg.ip_window]:
                    del self.per_ip[key]
            q = self.per_ip[ip]
            self._trim(q, now, self.cfg.ip_window)
            self._trim(self.total, now, self.cfg.global_window)
            if len(q) >= self.cfg.ip_limit:
                return "rate"
            if len(self.total) >= self.cfg.global_limit:
                return "busy"
            q.append(now)
            self.total.append(now)
            return ""


# ───────────── Telegram ─────────────


def tg_caption(wish: dict, admin_url: str, status: str) -> str:
    e = html.escape
    head = "🎄 <b>Новый шарик на ёлке — нужна проверка</b>" if status == "pending" else "🎄 <b>Новый шарик на ёлке</b>"
    lines = [
        head,
        "",
        f"<b>Имя:</b> {e(wish['name'])}",
        *([f"<b>Кому:</b> {e(wish['to'])}"] if wish.get("to") else []),
        f"<b>Цвет:</b> {e(COLORS.get(wish['color'], wish['color']))}",
        "",
        e(wish["text"]),
    ]
    if admin_url:
        lines += ["", f'<a href="{e(admin_url)}">Открыть модерацию</a>']
    return "\n".join(lines)[:1024]


def _multipart(fields: dict, file_field: str, filename: str, content: bytes, mime: str) -> tuple:
    boundary = "elka" + secrets.token_hex(12)
    parts = []
    for k, v in fields.items():
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
    parts.append(
        f'--{boundary}\r\nContent-Disposition: form-data; name="{file_field}"; filename="{filename}"\r\n'
        f"Content-Type: {mime}\r\n\r\n".encode()
        + content
        + b"\r\n"
    )
    parts.append(f"--{boundary}--\r\n".encode())
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


def _tg_call(cfg: Config, method: str, body: bytes, ctype: str) -> bool:
    req = urllib.request.Request(
        f"https://api.telegram.org/bot{cfg.tg_token}/{method}", data=body, headers={"Content-Type": ctype}
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return json.load(resp).get("ok") is True
    except (urllib.error.URLError, TimeoutError, ValueError, OSError) as exc:
        # В текст ошибки urllib может попасть URL с токеном — печатаем только тип.
        print(f"telegram {method} error: {type(exc).__name__}", flush=True)
        return False


def notify_telegram(cfg: Config, wish: dict, photo: bytes, ext: str):
    """Фото с подписью в группу; если фото не прошло (например, WEBP) — текстом. Ошибки только в журнал."""
    if not (cfg.tg_token and cfg.tg_chat):
        return
    admin_url = ""
    if cfg.admin_key:
        tab = "pending" if wish["status"] == "pending" else "approved"
        admin_url = f"{cfg.public_url}/api/elka/admin?" + urllib.parse.urlencode({"key": cfg.admin_key, "tab": tab})
    caption = tg_caption(wish, admin_url, wish["status"])
    fields = {"chat_id": cfg.tg_chat, "caption": caption, "parse_mode": "HTML"}
    if cfg.tg_thread.isdigit():
        fields["message_thread_id"] = cfg.tg_thread
    body, ctype = _multipart(fields, "photo", f"{wish['id']}.{ext}", photo, MIME[ext])
    if _tg_call(cfg, "sendPhoto", body, ctype):
        return
    payload = {"chat_id": cfg.tg_chat, "text": caption, "parse_mode": "HTML", "disable_web_page_preview": True}
    if cfg.tg_thread.isdigit():
        payload["message_thread_id"] = int(cfg.tg_thread)
    _tg_call(cfg, "sendMessage", json.dumps(payload).encode(), "application/json")


# ───────────── Админка ─────────────

ADMIN_CSS = """
*{box-sizing:border-box}body{margin:0;font:15px/1.4 -apple-system,system-ui,Segoe UI,Roboto,sans-serif;
background:#0e1621;color:#e8edf3}header{position:sticky;top:0;background:#0e1621;padding:12px 14px 8px;
border-bottom:1px solid #223046;z-index:2}h1{font-size:18px;margin:0 0 10px}nav{display:flex;gap:6px;flex-wrap:wrap}
nav a{color:#c9d4e2;text-decoration:none;padding:7px 12px;border-radius:999px;background:#17212f;font-size:14px}
nav a.on{background:#e2a93b;color:#1a1204;font-weight:600}main{padding:14px;display:grid;gap:12px;
grid-template-columns:repeat(auto-fill,minmax(260px,1fr))}.card{background:#17212f;border-radius:14px;padding:12px;
border-left:6px solid var(--c)}.card img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:50%;display:block;
max-width:220px;margin:0 auto 10px;border:4px solid var(--c);background:#0b111a}.n{font-weight:600}
.t{white-space:pre-wrap;word-break:break-word;margin:6px 0}.m{color:#8a99ad;font-size:13px}
.a{display:flex;gap:6px;margin-top:10px;flex-wrap:wrap}form{margin:0}button{font:inherit;border:0;border-radius:10px;
padding:9px 14px;cursor:pointer;color:#fff;background:#2b3a50}button.ok{background:#157a4f}button.no{background:#8a2a2a}
button.del{background:#3a3f47}.bar{padding:12px 14px 0;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.flash{background:#1d3a2a;color:#bfe8cf;padding:8px 12px;border-radius:10px}.empty{color:#8a99ad;padding:30px 14px}
[data-color=ruby]{--c:#C8102E}[data-color=gold]{--c:#E2A93B}[data-color=sapphire]{--c:#1F4FB8}
[data-color=emerald]{--c:#157A4F}[data-color=silver]{--c:#C9D1DC}
"""

FLASH = {
    "approve": "Одобрено — шарик на ёлке",
    "reject": "Отклонено",
    "delete": "Удалено",
    "approve_all": "Все поздравления на проверке одобрены",
    "missing": "Поздравление не найдено",
}


def admin_page(store: Store, key: str, tab: str, done: str) -> str:
    e = html.escape
    q = lambda **kw: e(urllib.parse.urlencode({"key": key, **kw}))
    counts = store.counts()
    tabs = "".join(
        f'<a href="/api/elka/admin?{q(tab=s)}" class="{"on" if s == tab else ""}">{TAB_TITLES[s]} · {counts[s]}</a>'
        for s in STATUSES
    )
    rows = store.list(tab, 300)

    def button(wid: str, action: str, label: str, cls: str, confirm: str = "") -> str:
        onsubmit = f' onsubmit="return confirm(\'{e(confirm)}\')"' if confirm else ""
        return (
            f'<form method="post" action="/api/elka/admin/decide"{onsubmit}>'
            f'<input type="hidden" name="key" value="{e(key)}"><input type="hidden" name="id" value="{e(wid)}">'
            f'<input type="hidden" name="tab" value="{e(tab)}"><input type="hidden" name="action" value="{action}">'
            f'<button class="{cls}">{label}</button></form>'
        )

    cards = []
    for r in rows:
        when = time.strftime("%d.%m.%Y %H:%M", time.localtime(r["created"]))
        actions = []
        if r["status"] != "approved":
            actions.append(button(r["id"], "approve", "Одобрить", "ok"))
        if r["status"] != "rejected":
            actions.append(button(r["id"], "reject", "Отклонить", "no"))
        actions.append(button(r["id"], "delete", "Удалить", "del", "Удалить поздравление и фото насовсем?"))
        cards.append(
            f'<article class="card" data-color="{e(r["color"])}">'
            f'<img src="/api/elka/admin/photo/{e(r["id"])}?{q()}" alt="" loading="lazy">'
            f'<div class="n">{e(r["name"])}{(" → " + e(r["recipient"])) if r.get("recipient") else ""}</div><div class="t">{e(r["text"])}</div>'
            f'<div class="m">{e(COLORS.get(r["color"], r["color"]))} · {when} · {e(r["id"])}</div>'
            f'<div class="a">{"".join(actions)}</div></article>'
        )
    bar = []
    if done in FLASH:
        bar.append(f'<span class="flash">{FLASH[done]}</span>')
    if tab == "pending" and rows:
        bar.append(button("", "approve_all", f"Одобрить все ({counts['pending']})", "ok",
                          "Одобрить все поздравления на проверке?"))
    body = "".join(cards) if cards else '<p class="empty">Здесь пока пусто.</p>'
    return (
        '<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        '<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow">'
        f"<title>Радио ёлка — модерация</title><style>{ADMIN_CSS}</style></head><body>"
        f"<header><h1>🎄 Радио ёлка — модерация</h1><nav>{tabs}</nav></header>"
        f'<div class="bar">{"".join(bar)}</div><main>{body}</main></body></html>'
    )


# ───────────── HTTP ─────────────


class App:
    def __init__(self, cfg: Config):
        self.cfg = cfg
        self.store = Store(cfg.data)
        self.limiter = RateLimiter(cfg)
        self.cache: dict = {}
        self.cache_lock = threading.Lock()

    def wishes_json(self, limit: int) -> bytes:
        now = time.monotonic()
        with self.cache_lock:
            hit = self.cache.get(limit)
            if hit and now - hit[0] < CACHE_TTL:
                return hit[1]
        total = self.store.counts()["approved"]
        data = json.dumps(
            {"total": total, "wishes": [public_wish(r) for r in self.store.list("approved", limit)]},
            ensure_ascii=False,
        ).encode()
        with self.cache_lock:
            self.cache[limit] = (now, data)
        return data

    def drop_cache(self):
        with self.cache_lock:
            self.cache.clear()


class Handler(BaseHTTPRequestHandler):
    server_version = "lemnity-elka"
    app: App  # задаётся в make_server

    def log_message(self, fmt, *args):  # без IP, тела и ключа админки (query не печатаем)
        print(f"{self.command} {self.path.split('?')[0]} -> {args[1] if len(args) > 1 else ''}", flush=True)

    # Ответы

    def _cors(self, methods: str = "GET, POST, OPTIONS"):
        origin = self.headers.get("Origin", "")
        if origin in self.app.cfg.origins:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", methods)
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Max-Age", "86400")

    def _send(self, status: int, body: bytes, ctype: str, cache: str = "no-store", extra: dict | None = None):
        self.send_response(status)
        self._cors()
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, status: int, payload: dict, cache: str = "no-store"):
        self._send(status, json.dumps(payload, ensure_ascii=False).encode(), "application/json; charset=utf-8", cache)

    def _error(self, status: int, code: str, message: str):
        self._json(status, {"ok": False, "error": code, "message": message})

    def _not_found(self):
        self._error(404, "not_found", "Не найдено")

    def _ip(self) -> str:
        return self.headers.get("X-Real-IP") or self.client_address[0]

    def _read_body(self, limit: int):
        """Тело запроса (bytes) или None — ответ с ошибкой уже отправлен."""
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0:
            self._error(400, "json", "Пустой запрос")
            return None
        if length > limit:
            # Дочитываем умеренно большое тело, чтобы клиент получил ответ, а не обрыв соединения.
            if length <= 2 * 1024 * 1024:
                self.rfile.read(length)
            self._error(413, "size", "Слишком большой запрос — возьмите фото поменьше")
            return None
        return self.rfile.read(length)

    def _admin_ok(self, key: str) -> bool:
        admin = self.app.cfg.admin_key
        return bool(admin) and hmac.compare_digest(key.encode(), admin.encode())

    # Методы

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        url = urllib.parse.urlsplit(self.path)
        path = url.path.rstrip("/")
        qs = urllib.parse.parse_qs(url.query)
        arg = lambda k, d="": (qs.get(k) or [d])[0]

        if path == "/api/elka/health":
            return self._json(200, {"ok": True})
        if path == "/api/elka/wishes":
            try:
                limit = int(arg("limit", str(LIMIT_DEFAULT)))
            except ValueError:
                limit = LIMIT_DEFAULT
            limit = max(1, min(LIMIT_MAX, limit))
            try:
                body = self.app.wishes_json(limit)
            except sqlite3.Error as exc:
                print(f"db error: {exc}", flush=True)
                return self._error(503, "store", "Ёлка ненадолго недоступна, попробуйте позже")
            return self._send(200, body, "application/json; charset=utf-8", "public, max-age=10")
        if path.startswith("/elka-photos/"):
            return self._public_photo(path[len("/elka-photos/"):])
        if path == "/api/elka/admin":
            if not self._admin_ok(arg("key")):
                return self._not_found()
            tab = arg("tab", "pending")
            tab = tab if tab in STATUSES else "pending"
            page = admin_page(self.app.store, arg("key"), tab, arg("done")).encode()
            return self._send(200, page, "text/html; charset=utf-8", "no-store",
                              {"X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer"})
        if path.startswith("/api/elka/admin/photo/"):
            if not self._admin_ok(arg("key")):
                return self._not_found()
            wid = path.rsplit("/", 1)[-1]
            row = self.app.store.get(wid) if ID_RE.match(wid) else None
            if not row:
                return self._not_found()
            return self._file(self.app.store.photo_path(wid, row["ext"]), row["ext"], "private, max-age=3600")
        return self._not_found()

    def _public_photo(self, name: str):
        m = PHOTO_NAME_RE.match(name)
        if not m:
            return self._not_found()
        return self._file(os.path.join(self.app.store.public, name), m.group(2), "public, max-age=2592000, immutable")

    def _file(self, path: str, ext: str, cache: str):
        try:
            with open(path, "rb") as fh:
                data = fh.read()
        except OSError:
            return self._not_found()
        self._send(200, data, MIME[ext], cache, {"X-Content-Type-Options": "nosniff"})

    def do_POST(self):
        path = urllib.parse.urlsplit(self.path).path.rstrip("/")
        if path == "/api/elka/wish":
            return self._post_wish()
        if path == "/api/elka/admin/decide":
            return self._admin_decide()
        return self._not_found()

    def _post_wish(self):
        origin = self.headers.get("Origin", "")
        if origin and origin not in self.app.cfg.origins:
            return self._error(403, "origin", "Запрос с чужого сайта")
        raw = self._read_body(MAX_BODY)
        if raw is None:
            return
        try:
            data = json.loads(raw)
            if not isinstance(data, dict):
                raise ValueError
        except ValueError:
            return self._error(400, "json", "Не удалось прочитать запрос")

        cfg = self.app.cfg
        status = "pending" if cfg.premoderation else "approved"
        # Ловушка для ботов: скрытое поле. Боту отвечаем «ок», но ничего не сохраняем.
        if str(data.get("website", "")).strip():
            fake = secrets.token_hex(5)
            return self._json(200, {"ok": True, "id": fake, "status": status, "wish": None})
        try:
            wish, photo, ext = validate_wish(data)
        except CheckError as err:
            return self._error(err.status, err.code, err.message)

        limited = self.app.limiter.check(self._ip())
        if limited == "rate":
            return self._error(429, "rate", "Вы уже повесили несколько шариков — следующий можно через 10 минут")
        if limited == "busy":
            return self._error(429, "busy", "Сейчас очень много поздравлений — попробуйте через минуту")

        try:
            saved = self.app.store.add(wish, photo, ext, status)
        except (OSError, sqlite3.Error) as exc:
            print(f"store error: {type(exc).__name__}: {exc}", flush=True)
            return self._error(503, "store", "Не удалось сохранить поздравление, попробуйте чуть позже")
        if status == "approved":
            self.app.drop_cache()
        # Telegram — в фоне: ответ человеку не ждёт и не зависит от него.
        threading.Thread(target=notify_telegram, args=(cfg, saved, photo, ext), daemon=True).start()

        out = public_wish(saved)
        out["mine"] = True
        if status != "approved":
            # Публично фото появится только после одобрения; страница показывает своё локальное превью.
            out["photo"] = ""
        return self._json(200, {"ok": True, "id": saved["id"], "status": status, "wish": out})

    def _admin_decide(self):
        if not self.app.cfg.admin_key:
            return self._not_found()
        raw = self._read_body(ADMIN_MAX_BODY)
        if raw is None:
            return
        ctype = self.headers.get("Content-Type", "")
        if ctype.startswith("application/json"):
            try:
                form = json.loads(raw)
                form = {k: str(v) for k, v in form.items()} if isinstance(form, dict) else {}
            except ValueError:
                form = {}
        else:
            form = {k: v[0] for k, v in urllib.parse.parse_qs(raw.decode("utf-8", "replace")).items()}
        key = form.get("key", "")
        if not self._admin_ok(key):
            return self._not_found()
        action, wid = form.get("action", ""), form.get("id", "")
        tab = form.get("tab", "pending")
        tab = tab if tab in STATUSES else "pending"
        store = self.app.store
        if action == "approve_all":
            store.approve_all()
            done = action
        elif action in ("approve", "reject", "delete") and ID_RE.match(wid):
            if action == "delete":
                ok = store.delete(wid)
            else:
                ok = store.set_status(wid, "approved" if action == "approve" else "rejected")
            done = action if ok else "missing"
        else:
            return self._error(400, "action", "Неизвестное действие")
        self.app.drop_cache()
        if ctype.startswith("application/json"):
            return self._json(200, {"ok": done != "missing", "done": done})
        location = "/api/elka/admin?" + urllib.parse.urlencode({"key": key, "tab": tab, "done": done})
        self.send_response(303)
        self.send_header("Location", location)
        self.send_header("Content-Length", "0")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()


def make_server(cfg: Config) -> ThreadingHTTPServer:
    app = App(cfg)
    handler = type("ElkaHandler", (Handler,), {"app": app})
    server = ThreadingHTTPServer((HOST, cfg.port), handler)
    server.daemon_threads = True
    server.app = app
    return server


if __name__ == "__main__":
    # Файлы фото должны читаться nginx (www-data): права 0644 на файлы, 0755 на папки.
    os.umask(0o022)
    config = Config()
    srv = make_server(config)
    print(
        f"elka service on {HOST}:{config.port}, premoderation={config.premoderation}, "
        f"admin={bool(config.admin_key)}, telegram={bool(config.tg_token and config.tg_chat)}",
        flush=True,
    )
    srv.serve_forever()
