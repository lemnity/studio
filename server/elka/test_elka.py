"""
Тесты «Радио ёлки»: python3 -m unittest -v (в папке server/elka).
Картинки собираются вручную (без PIL): JPEG — минимальный однотонный baseline, PNG — через zlib+struct.
"""

import base64
import json
import os
import shutil
import struct
import tempfile
import threading
import unittest
import urllib.error
import urllib.parse
import urllib.request
import zlib

import elka_check as check
import elka_service as service


def make_jpeg(w: int = 512, h: int = 512) -> bytes:
    """Однотонный серый baseline JPEG: у каждого блока DC=0 и сразу EOB (по одному биту «0»)."""
    seg = lambda m, p: b"\xff" + bytes([m]) + struct.pack(">H", len(p) + 2) + p
    out = b"\xff\xd8"
    out += seg(0xE0, b"JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00")
    out += seg(0xDB, b"\x00" + b"\x01" * 64)
    out += seg(0xC0, b"\x08" + struct.pack(">HH", h, w) + b"\x01\x01\x11\x00")
    out += seg(0xC4, b"\x00" + b"\x01" + b"\x00" * 15 + b"\x00")
    out += seg(0xC4, b"\x10" + b"\x01" + b"\x00" * 15 + b"\x00")
    out += seg(0xDA, b"\x01\x01\x00\x00\x3f\x00")
    blocks = ((w + 7) // 8) * ((h + 7) // 8)
    out += b"\x00" * ((blocks * 2 + 7) // 8)
    return out + b"\xff\xd9"


def make_png(w: int = 512, h: int = 512) -> bytes:
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    raw = b"".join(b"\x00" + b"\xc8\x10\x2e" * w for _ in range(h))
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )


def data_url(data: bytes, mime: str = "image/jpeg") -> str:
    return f"data:{mime};base64," + base64.b64encode(data).decode()


def wish_body(**over) -> dict:
    body = {
        "name": "Анна, Заречный",
        "text": "С Новым годом!\n\n\nСчастья, тепла и   добра всем слушателям 🎄",
        "color": "ruby",
        "photo": data_url(make_jpeg()),
        "elapsed": 9000,
        "website": "",
    }
    body.update(over)
    return body


# ───────────── Очистка и валидация ─────────────


class CleanTest(unittest.TestCase):
    def test_text_collapses_spaces_and_newlines(self):
        self.assertEqual(check.clean_text("  Привет \r\n\r\n\n  мир\t\t!  "), "Привет\nмир !")

    def test_name_single_line(self):
        self.assertEqual(check.clean_name(" Анна \n  из\tТюмени "), "Анна из Тюмени")

    def test_invisible_chars_removed(self):
        self.assertEqual(check.clean_name("Ан​на"), "Анна")


class ValidateTest(unittest.TestCase):
    def assertCode(self, body, code, status=400):
        with self.assertRaises(check.CheckError) as ctx:
            check.validate_wish(body)
        self.assertEqual(ctx.exception.code, code)
        self.assertEqual(ctx.exception.status, status)
        self.assertTrue(ctx.exception.message)

    def test_ok(self):
        wish, photo, ext = check.validate_wish(wish_body())
        self.assertEqual(ext, "jpg")
        self.assertEqual(wish["text"], "С Новым годом!\nСчастья, тепла и добра всем слушателям 🎄")
        self.assertEqual(wish["color"], "ruby")
        self.assertEqual(photo[:3], b"\xff\xd8\xff")

    def test_to_optional(self):
        wish, _, _ = check.validate_wish(wish_body())
        self.assertEqual(wish["to"], "")
        wish, _, _ = check.validate_wish(wish_body(to="  Маме и   папе "))
        self.assertEqual(wish["to"], "Маме и папе")
        with self.assertRaises(check.CheckError):
            check.validate_wish(wish_body(to="а" * 61))
        with self.assertRaises(check.CheckError):
            check.validate_wish(wish_body(to="пишите t.me/spam"))

    def test_png_ok(self):
        _, _, ext = check.validate_wish(wish_body(photo=data_url(make_png(), "image/png")))
        self.assertEqual(ext, "png")

    def test_webp_magic_only(self):
        webp = b"RIFF" + struct.pack("<I", 30) + b"WEBPVP8 " + b"\x00" * 22
        _, _, ext = check.validate_wish(wish_body(photo=data_url(webp, "image/webp")))
        self.assertEqual(ext, "webp")

    def test_too_fast(self):
        self.assertCode(wish_body(elapsed=1500), "too_fast")
        self.assertCode(wish_body(elapsed=None), "too_fast")
        self.assertCode(wish_body(elapsed=True), "too_fast")

    def test_name_length(self):
        self.assertCode(wish_body(name="А"), "name")
        self.assertCode(wish_body(name="   "), "name")
        self.assertCode(wish_body(name="Я" * 61), "name")
        check.validate_wish(wish_body(name="Ян"))

    def test_text_length(self):
        self.assertCode(wish_body(text="Ур"), "text")
        self.assertCode(wish_body(text="а" * 281), "text")
        check.validate_wish(wish_body(text="Ура"))
        check.validate_wish(wish_body(text="С праздником! " * 20))  # 280 после обрезки краёв

    def test_color(self):
        self.assertCode(wish_body(color="pink"), "color")
        self.assertCode(wish_body(color=None), "color")
        for c in ("ruby", "gold", "sapphire", "emerald", "silver"):
            check.validate_wish(wish_body(color=c))

    def test_links_phones_nicks(self):
        for text in (
            "Заходите на https://example.org",
            "Подписывайтесь www.radio.ru",
            "Наш канал t.me/abcdef",
            "Скидки на shop-tyumen.ru",
            "Пишите @tyumen_radio",
            "Звоните 8 (912) 345-67-89",
            "Звоните +79123456789",
            "Тел. 45-67-89",
            "почта me@mail.ru",
        ):
            with self.subTest(text=text):
                self.assertCode(wish_body(text=text), "links")
        self.assertCode(wish_body(name="Вася vk.com/vasya"), "links")

    def test_numbers_that_are_not_phones(self):
        for text in (
            "С наступающим 2026 годом!",
            "Прощай 2025, здравствуй 2026",
            "Встречаем 31.12.2025 в 23:59",
            "Желаю 1000000 улыбок",
            "Т.е. счастья в новом году!",
        ):
            with self.subTest(text=text):
                check.validate_wish(wish_body(text=text))

    def test_bad_words_error(self):
        with self.assertRaises(check.CheckError) as ctx:
            check.validate_wish(wish_body(text="Ну ты и сука"))
        self.assertEqual(ctx.exception.code, "bad_words")
        self.assertEqual(ctx.exception.message, "Пожалуйста, без грубых слов — это новогодняя ёлка 🙂")
        self.assertCode(wish_body(name="Хуйло"), "bad_words")

    def test_photo_errors(self):
        self.assertCode(wish_body(photo=""), "photo")
        self.assertCode(wish_body(photo="https://x.ru/a.jpg"), "photo_type")
        self.assertCode(wish_body(photo="data:image/gif;base64,R0lGODlh"), "photo_type")
        self.assertCode(wish_body(photo="data:image/jpeg;base64,!!!не base64"), "photo_type")
        self.assertCode(wish_body(photo=data_url(b"GIF89a" + b"\x00" * 100)), "photo_type")
        self.assertCode(wish_body(photo=data_url(make_jpeg(512, 300))), "photo_shape")
        self.assertCode(wish_body(photo=data_url(make_jpeg(128, 128))), "photo_shape")
        self.assertCode(wish_body(photo=data_url(make_png(2048, 2048), "image/png")), "photo_shape")
        big = make_jpeg() + b"\x00" * (500 * 1024)
        self.assertCode(wish_body(photo=data_url(big)), "photo_size", 413)

    def test_photo_square_tolerance(self):
        check.validate_wish(wish_body(photo=data_url(make_jpeg(512, 511))))
        check.validate_wish(wish_body(photo=data_url(make_jpeg(256, 256))))
        check.validate_wish(wish_body(photo=data_url(make_jpeg(1024, 1024))))


# ───────────── Фильтр мата ─────────────


class BadWordsTest(unittest.TestCase):
    TRUE = [
        "хуй", "Нахуя это всё", "охуенный праздник", "ХУЙ", "хуйня", "по-хуй",
        "пизда", "спиздили ёлку", "пиздец", "ебать", "ёбаный снег", "заебал этот год", "уебок", "ебло", "ёб твою",
        "блядь", "бля", "блять", "выблядок", "сука", "суки", "сукин сын", "мудак", "мудачьё", "пидор", "пидарас",
        "гандон", "гондон", "шлюха", "залупа", "дрочить", "долбоёб", "долбаеб", "похер", "херня",
        "дебил", "идиоты", "мразь", "урод", "тварь", "чмо", "ублюдок", "говно", "жопа",
        # обход латиницей, цифрами, символами, растяжкой и пробелами
        "xyй", "хyй", "hui", "huy", "nahuy", "pizdec", "pizda", "blyat", "blyad", "suka", "cyka", "сyка",
        "3алупа", "пи3да", "e6ать", "eбать", "@х сук@", "хууууй", "ссуукаа", "х у й", "п и з д а", "п.и.з.д.а",
        "x​уй", "ｈｕｉ", "ху́й", "mudak", "pidor", "zaebal", "yebat",
    ]
    FALSE = [
        "употребление", "скипидар", "сукно", "суконный", "сукровица", "суккуленты", "на суку сидит снегирь",
        "хлебать", "колебание", "небо", "учебник", "требую", "ребята", "серебро", "мебель", "себе", "тебе",
        "победа", "пребывать", "гребля", "погребать", "ебонит", "Ебург", "Екатеринбург",
        "корабля", "рубля", "сабля", "дирижабля", "бляха-муха", "оскорбление",
        "страхуй", "застрахуйте", "психуй", "не психуйте", "хулиган", "художник", "чихуахуа",
        "мандарины", "мандарин", "педикюр", "Херсон", "уродился урожай", "чмоки-чмоки",
        "застрахую", "команда", "рубашка", "сучок", "колхоз", "Тюмень", "Заречный",
        "С Новым годом! Счастья, здоровья и тепла вашей семье, пусть сбываются мечты!",
        "Happy New Year", "Merry Christmas and best wishes", "Anna",
        "Дед Мороз и Снегурочка", "ёлочка гори", "колебаться", "ребус", "Хлебушек", "небесный",
        "пробуждение", "употреблять", "ребёнок", "любимые", "дебют", "дебаты",
    ]

    def test_true_positives(self):
        for text in self.TRUE:
            with self.subTest(text=text):
                self.assertTrue(check.has_bad_words(text), text)

    def test_false_positives(self):
        for text in self.FALSE:
            with self.subTest(text=text):
                self.assertFalse(check.has_bad_words(text), text)


# ───────────── Размеры картинок ─────────────


class ImageTest(unittest.TestCase):
    def test_jpeg_size(self):
        self.assertEqual(check.jpeg_size(make_jpeg(512, 512)), (512, 512))
        self.assertEqual(check.jpeg_size(make_jpeg(640, 480)), (640, 480))

    def test_jpeg_progressive_sof2(self):
        data = make_jpeg(300, 300).replace(b"\xff\xc0", b"\xff\xc2", 1)
        self.assertEqual(check.jpeg_size(data), (300, 300))

    def test_jpeg_broken(self):
        self.assertIsNone(check.jpeg_size(b"\xff\xd8\xff"))
        self.assertIsNone(check.jpeg_size(b"\xff\xd8\xff\xda\x00\x08"))  # данные без SOF
        self.assertIsNone(check.jpeg_size(make_jpeg()[:30]))
        self.assertIsNone(check.jpeg_size(b"not a jpeg"))

    def test_png_size(self):
        self.assertEqual(check.png_size(make_png(512, 512)), (512, 512))
        self.assertEqual(check.png_size(make_png(300, 200)), (300, 200))
        self.assertIsNone(check.png_size(b"\x89PNG\r\n\x1a\n"))

    def test_kind(self):
        self.assertEqual(check.image_kind(make_jpeg()), "jpg")
        self.assertEqual(check.image_kind(make_png(4, 4)), "png")
        self.assertEqual(check.image_kind(b"RIFF\x00\x00\x00\x00WEBPVP8 "), "webp")
        self.assertEqual(check.image_kind(b"GIF89a"), "")


# ───────────── Сервис целиком ─────────────


class ServiceTest(unittest.TestCase):
    KEY = "test-admin-key"

    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="elka-test-")
        os.umask(0o022)
        cfg = service.Config(
            port=0, data=self.tmp, premoderation=True, admin_key=self.KEY, tg_token="", tg_chat="",
            ip_limit=3, global_limit=60, origins="https://lemmus.studio",
        )
        self.server = service.make_server(cfg)
        self.base = f"http://127.0.0.1:{self.server.server_address[1]}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.server.app.store.db.close()
        shutil.rmtree(self.tmp, ignore_errors=True)

    def request(self, method, path, body=None, headers=None, form=False):
        headers = dict(headers or {})
        data = None
        if body is not None:
            if form:
                data = urllib.parse.urlencode(body).encode()
                headers.setdefault("Content-Type", "application/x-www-form-urlencoded")
            else:
                data = json.dumps(body).encode()
                headers.setdefault("Content-Type", "application/json")
        req = urllib.request.Request(self.base + path, data=data, method=method, headers=headers)

        class NoRedirect(urllib.request.HTTPRedirectHandler):
            def redirect_request(self, *a, **k):
                return None

        opener = urllib.request.build_opener(NoRedirect)
        try:
            with opener.open(req, timeout=10) as resp:
                return resp.status, dict(resp.headers), resp.read()
        except urllib.error.HTTPError as err:
            return err.code, dict(err.headers), err.read()

    def post_wish(self, ip="10.0.0.1", **over):
        return self.request("POST", "/api/elka/wish", wish_body(**over), {"X-Real-IP": ip})

    def test_health(self):
        status, _, body = self.request("GET", "/api/elka/health")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body), {"ok": True})

    def test_full_flow_pending_approve(self):
        status, _, body = self.post_wish()
        self.assertEqual(status, 200, body)
        res = json.loads(body)
        self.assertTrue(res["ok"])
        self.assertEqual(res["status"], "pending")
        wid = res["id"]
        self.assertRegex(wid, r"^[0-9a-f]{10}$")
        self.assertEqual(res["wish"]["name"], "Анна, Заречный")
        self.assertTrue(res["wish"]["mine"])

        # Фото сохранено, но не публично; в ленте пока пусто.
        photo = os.path.join(self.tmp, "photos", f"{wid}.jpg")
        public = os.path.join(self.tmp, "public", f"{wid}.jpg")
        self.assertTrue(os.path.exists(photo))
        self.assertFalse(os.path.exists(public))
        self.assertEqual(os.stat(photo).st_mode & 0o777, 0o644)
        status, headers, body = self.request("GET", "/api/elka/wishes")
        self.assertEqual(status, 200)
        self.assertEqual(headers.get("Cache-Control"), "public, max-age=10")
        self.assertEqual(json.loads(body), {"total": 0, "wishes": []})
        self.assertEqual(self.request("GET", f"/elka-photos/{wid}.jpg")[0], 404)

        # Админка: без ключа и с неверным ключом — 404; с ключом видна карточка и фото.
        self.assertEqual(self.request("GET", "/api/elka/admin")[0], 404)
        self.assertEqual(self.request("GET", "/api/elka/admin?key=wrong")[0], 404)
        status, _, page = self.request("GET", f"/api/elka/admin?key={self.KEY}")
        self.assertEqual(status, 200)
        page = page.decode()
        self.assertIn("Анна, Заречный", page)
        self.assertIn("На проверке · 1", page)
        status, headers, img = self.request("GET", f"/api/elka/admin/photo/{wid}?key={self.KEY}")
        self.assertEqual(status, 200)
        self.assertEqual(headers["Content-Type"], "image/jpeg")
        self.assertEqual(img, make_jpeg())
        self.assertEqual(self.request("GET", f"/api/elka/admin/photo/{wid}?key=wrong")[0], 404)

        # Одобряем формой: 303 обратно в админку.
        status, headers, _ = self.request(
            "POST", "/api/elka/admin/decide", {"key": self.KEY, "id": wid, "action": "approve", "tab": "pending"},
            form=True,
        )
        self.assertEqual(status, 303)
        self.assertTrue(headers["Location"].startswith("/api/elka/admin?"))
        self.assertIn("done=approve", headers["Location"])

        status, _, body = self.request("GET", "/api/elka/wishes?limit=5")
        data = json.loads(body)
        self.assertEqual(data["total"], 1)
        self.assertEqual(
            data["wishes"][0],
            {
                "id": wid,
                "name": "Анна, Заречный",
                "to": "",
                "text": "С Новым годом!\nСчастья, тепла и добра всем слушателям 🎄",
                "color": "ruby",
                "photo": f"/elka-photos/{wid}.jpg",
                "created": data["wishes"][0]["created"],
            },
        )
        self.assertTrue(os.path.exists(public))
        self.assertEqual(os.stat(public).st_mode & 0o777, 0o644)
        status, headers, img = self.request("GET", f"/elka-photos/{wid}.jpg")
        self.assertEqual(status, 200)
        self.assertEqual(img, make_jpeg())

        # Отклоняем — фото уходит из public/ и из ленты (кэш сброшен).
        self.request("POST", "/api/elka/admin/decide", {"key": self.KEY, "id": wid, "action": "reject"}, form=True)
        self.assertFalse(os.path.exists(public))
        self.assertTrue(os.path.exists(photo))
        self.assertEqual(json.loads(self.request("GET", "/api/elka/wishes")[2])["total"], 0)

        # Удаляем — исчезают запись и файл.
        self.request("POST", "/api/elka/admin/decide", {"key": self.KEY, "id": wid, "action": "delete"}, form=True)
        self.assertFalse(os.path.exists(photo))
        self.assertIsNone(self.server.app.store.get(wid))

    def test_approve_all_and_order(self):
        ids = []
        for i in range(3):
            status, _, body = self.post_wish(ip=f"10.0.1.{i}", name=f"Гость {i}", color="gold")
            self.assertEqual(status, 200, body)
            ids.append(json.loads(body)["id"])
        status, _, _ = self.request("POST", "/api/elka/admin/decide",
                                    {"key": self.KEY, "action": "approve_all"}, form=True)
        self.assertEqual(status, 303)
        data = json.loads(self.request("GET", "/api/elka/wishes")[2])
        self.assertEqual(data["total"], 3)
        self.assertEqual([w["id"] for w in data["wishes"]], ids[::-1])  # новые первыми
        self.assertEqual(len(json.loads(self.request("GET", "/api/elka/wishes?limit=1")[2])["wishes"]), 1)
        self.assertEqual(len(os.listdir(os.path.join(self.tmp, "public"))), 3)

    def test_png_saved_with_png_extension(self):
        self.server.app.cfg.premoderation = False
        status, _, body = self.post_wish(photo=data_url(make_png(), "image/png"))
        res = json.loads(body)
        self.assertEqual(res["status"], "approved")
        self.assertEqual(res["wish"]["photo"], f"/elka-photos/{res['id']}.png")
        self.assertTrue(os.path.exists(os.path.join(self.tmp, "public", f"{res['id']}.png")))
        data = json.loads(self.request("GET", "/api/elka/wishes")[2])
        self.assertEqual(data["wishes"][0]["photo"], f"/elka-photos/{res['id']}.png")

    def test_errors(self):
        status, _, body = self.post_wish(text="Ну ты и сука")
        self.assertEqual(status, 400)
        self.assertEqual(
            json.loads(body),
            {"ok": False, "error": "bad_words", "message": "Пожалуйста, без грубых слов — это новогодняя ёлка 🙂"},
        )
        self.assertEqual(json.loads(self.post_wish(color="pink")[2])["error"], "color")
        self.assertEqual(self.post_wish(elapsed=100)[0], 400)
        # Ловушка: бот получает «ок», но ничего не сохраняется.
        status, _, body = self.post_wish(website="http://spam")
        self.assertEqual(status, 200)
        self.assertEqual(self.server.app.store.counts()["pending"], 0)
        # Чужой Origin.
        status, _, _ = self.request("POST", "/api/elka/wish", wish_body(), {"Origin": "https://evil.example"})
        self.assertEqual(status, 403)
        # Слишком большое тело — 413.
        status, _, body = self.post_wish(photo="data:image/jpeg;base64," + "A" * (720 * 1024))
        self.assertEqual(status, 413)
        # Битый JSON.
        req = urllib.request.Request(self.base + "/api/elka/wish", data=b"{oops", method="POST")
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            urllib.request.urlopen(req, timeout=5)
        self.assertEqual(ctx.exception.code, 400)

    def test_rate_limit_per_ip(self):
        for i in range(3):
            self.assertEqual(self.post_wish(ip="10.9.9.9")[0], 200)
        status, _, body = self.post_wish(ip="10.9.9.9")
        self.assertEqual(status, 429)
        self.assertEqual(json.loads(body)["error"], "rate")
        self.assertEqual(self.post_wish(ip="10.9.9.10")[0], 200)  # другой адрес — можно

    def test_rate_limit_global(self):
        self.server.app.cfg.global_limit = 2
        self.assertEqual(self.post_wish(ip="10.1.1.1")[0], 200)
        self.assertEqual(self.post_wish(ip="10.1.1.2")[0], 200)
        status, _, body = self.post_wish(ip="10.1.1.3")
        self.assertEqual(status, 429)
        self.assertEqual(json.loads(body)["error"], "busy")

    def test_cors(self):
        status, headers, _ = self.request("GET", "/api/elka/wishes", headers={"Origin": "https://lemmus.studio"})
        self.assertEqual(headers.get("Access-Control-Allow-Origin"), "https://lemmus.studio")
        status, headers, _ = self.request("OPTIONS", "/api/elka/wish", headers={"Origin": "https://lemmus.studio"})
        self.assertEqual(status, 204)
        self.assertIn("POST", headers.get("Access-Control-Allow-Methods", ""))
        _, headers, _ = self.request("GET", "/api/elka/wishes", headers={"Origin": "https://evil.example"})
        self.assertNotIn("Access-Control-Allow-Origin", headers)

    def test_wishes_cache(self):
        self.server.app.cfg.premoderation = False
        self.assertEqual(json.loads(self.request("GET", "/api/elka/wishes")[2])["total"], 0)
        # Запись мимо HTTP не сбрасывает кэш: 10 секунд отдаётся старый ответ.
        wish, photo, ext = check.validate_wish(wish_body())
        self.server.app.store.add(wish, photo, ext, "approved")
        self.assertEqual(json.loads(self.request("GET", "/api/elka/wishes")[2])["total"], 0)
        # Новое одобренное через API кэш сбрасывает.
        self.assertEqual(self.post_wish()[0], 200)
        self.assertEqual(json.loads(self.request("GET", "/api/elka/wishes")[2])["total"], 2)

    def test_admin_disabled_without_key(self):
        self.server.app.cfg.admin_key = ""
        self.assertEqual(self.request("GET", "/api/elka/admin?key=")[0], 404)
        status, _, _ = self.request("POST", "/api/elka/admin/decide", {"key": "", "action": "approve_all"}, form=True)
        self.assertEqual(status, 404)

    def test_sync_public_on_start(self):
        # Лишний файл в public/ (например, после сбоя) убирается при старте.
        stray = os.path.join(self.tmp, "public", "0123456789.jpg")
        with open(stray, "wb") as fh:
            fh.write(make_jpeg())
        service.Store(self.tmp).sync_public()
        self.assertFalse(os.path.exists(stray))

    def test_telegram_caption(self):
        cap = service.tg_caption({"name": "Анна <b>", "text": "С праздником & ура", "color": "gold"},
                                 "https://lemmus.studio/api/elka/admin?key=k", "pending")
        self.assertIn("Анна &lt;b&gt;", cap)
        self.assertIn("Золотой", cap)
        self.assertIn("&amp; ура", cap)
        self.assertIn("модерацию", cap)
        self.assertLessEqual(len(cap), 1024)


if __name__ == "__main__":
    unittest.main()
