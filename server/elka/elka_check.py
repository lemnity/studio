"""
Проверки для «Радио ёлки» (elka_service.py): очистка имени и текста, запрет ссылок/телефонов/@-ников,
фильтр мата и оскорблений, разбор картинки из data:URL. Только чистые функции — их же гоняет test_elka.py.
"""

import base64
import binascii
import re
import unicodedata

COLORS = {
    "ruby": "Рубиновый",
    "gold": "Золотой",
    "sapphire": "Сапфировый",
    "emerald": "Изумрудный",
    "silver": "Серебряный",
}

NAME_MIN, NAME_MAX = 2, 60
TO_MAX = 60   # «Кому» — необязательное поле
TEXT_MIN, TEXT_MAX = 3, 280
MIN_FILL_MS = 4000
PHOTO_MAX = 500 * 1024
SIDE_MIN, SIDE_MAX = 256, 1024

BAD_WORDS_MESSAGE = "Пожалуйста, без грубых слов — это новогодняя ёлка 🙂"


class CheckError(Exception):
    """Поздравление не прошло проверку: HTTP-статус, код ошибки и сообщение для человека."""

    def __init__(self, status: int, code: str, message: str):
        super().__init__(code)
        self.status = status
        self.code = code
        self.message = message


# ───────────── Очистка текста ─────────────

# Невидимые символы: ими разбивают слова, чтобы обойти фильтр («х​уй»).
_INVISIBLE = re.compile(r"[­͏؜ᅟᅠ឴឵᠎​-‏‪-‮⁠-⁯﻿]")
_CONTROL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f-\x9f]")


def _base_clean(s: str) -> str:
    s = unicodedata.normalize("NFKC", str(s))
    s = s.replace("\r\n", "\n").replace("\r", "\n")
    s = _INVISIBLE.sub("", s)
    s = s.replace("\t", " ")
    return _CONTROL.sub("", s)


def clean_name(s: str) -> str:
    """Имя в одну строку: пробелы схлопнуты, края обрезаны."""
    return re.sub(r"\s+", " ", _base_clean(s)).strip()


def clean_text(s: str) -> str:
    """Текст: пробелы внутри строк схлопнуты, пустые строки убраны (не больше одного перевода подряд)."""
    lines = [re.sub(r"[^\S\n]+", " ", line).strip() for line in _base_clean(s).split("\n")]
    return "\n".join(line for line in lines if line).strip()


def _letters(s: str) -> int:
    return sum(1 for ch in s if ch.isalpha())


# ───────────── Ссылки, телефоны, @-ники ─────────────

_URL = re.compile(
    r"(?:https?://|www\.|\bt\.me/|\b[\w-]+\.(?:ru|рф|su|com|net|org|info|biz|io|me|pro|online|site|store|shop|xyz"
    r"|club|top|app|dev|link|ly|cc|tv|fm|by|kz|ua|uz|tj|onion|gg|to|co)\b)",
    re.IGNORECASE,
)
_NICK = re.compile(r"@[\w.]{2,}")
_DIGITS_RUN = re.compile(r"\+?\d[\d\s().\-]{5,}\d")
_LOCAL_PHONE = re.compile(r"(?<![\d.])\d{2,3}[-\s]\d{2}[-\s]\d{2}(?![\d.])")
_DATE = re.compile(r"\d{1,2}[./-]\d{1,2}[./-](?:\d{2}|\d{4})")


def _looks_like_phone(run: str) -> bool:
    groups = re.findall(r"\d+", run)
    digits = "".join(groups)
    if len(digits) < 10:
        return False
    # «2025–2026», «2026 2027» — годы, а не номер.
    if all(len(g) == 4 and g[:2] in ("19", "20") for g in groups):
        return False
    # «31.12.2025 01.01.2026» — даты.
    if not _DATE.sub("", run).strip(" .-()"):
        return False
    return True


def has_contacts(s: str) -> bool:
    """Ссылка, телефон, e-mail или @-ник: поздравление — не объявление."""
    if _URL.search(s) or _NICK.search(s):
        return True
    if _LOCAL_PHONE.search(s):
        return True
    return any(_looks_like_phone(m.group(0)) for m in _DIGITS_RUN.finditer(s))


# ───────────── Мат и оскорбления ─────────────

# Латиница, похожая на кириллицу по виду (обход «xyй», «cyka», «nизда»), плюс цифры и символы.
_LOOKALIKE = str.maketrans({
    "a": "а", "b": "б", "c": "с", "d": "д", "e": "е", "f": "ф", "g": "г", "h": "н", "i": "и", "j": "й",
    "k": "к", "l": "л", "m": "м", "n": "п", "o": "о", "p": "р", "q": "к", "r": "г", "s": "с", "t": "т",
    "u": "и", "v": "в", "w": "ш", "x": "х", "y": "у", "z": "з",
    "0": "о", "3": "з", "4": "ч", "6": "б", "@": "а", "$": "с",
})
# Транслит по звучанию («hui», «pizdec», «blyat», «suka»): сначала буквосочетания, потом одиночные буквы.
_TRANSLIT_PAIRS = [
    ("shch", "щ"), ("sch", "щ"), ("yo", "е"), ("jo", "е"), ("yu", "ю"), ("ju", "ю"), ("ya", "я"), ("ja", "я"),
    ("ye", "е"), ("je", "е"), ("zh", "ж"), ("kh", "х"), ("ch", "ч"), ("sh", "ш"), ("ts", "ц"),
]
_TRANSLIT = str.maketrans({
    "a": "а", "b": "б", "c": "ц", "d": "д", "e": "е", "f": "ф", "g": "г", "h": "х", "i": "и", "j": "й",
    "k": "к", "l": "л", "m": "м", "n": "н", "o": "о", "p": "п", "q": "к", "r": "р", "s": "с", "t": "т",
    "u": "у", "v": "в", "w": "в", "x": "х", "z": "з",
    "0": "о", "3": "з", "4": "ч", "6": "б", "@": "а", "$": "с",
})
_VOWELS = "аеиоуыэюяaeiou"

_TOKEN = re.compile(r"[0-9a-zа-я@$]+")
_CYR_ONLY = re.compile(r"[а-я]+")

# Корни. Где корень встречается внутри обычных слов, он привязан к началу слова или к приставкам:
# «скипидар», «употребление», «хлебать», «небо», «сукно», «корабля», «рубля», «страхуй», «мандарин» — не мат.
_EB_PREFIX = r"(?:за|на|по|у|вы|от|об|объ|до|под|раз|разъ|рас|съ|въ|взъ|при|пере|недо|про|из|изъ|долб[оа])"
_BAD = [re.compile(p) for p in (
    r"(?<!стра)(?<!пси)ху[йеяюи]",                       # хуй, нахуя, охуел (но «страхуй», «психуй»)
    r"п[иеё]зд",                                         # пизда, спиздил, пездюк
    r"^" + _EB_PREFIX + r"?(?!ебург)еб(?:а|у|и|е|л|н|ок|ыв|$)",  # ебать, заебал, ёбнуть, уебок (не «Ебург»)
    r"^(?:вы)?бляд|^бля(?:т|ть)?$",                      # блядь, бля, блять (не «сабля», «рубля», «бляха»)
    r"^сук(?:а|и|ам|ами|ах|ой|ою|ин|ина|ины|ино|ину|иным)$",  # сука, сукин (не «сукно», «на суку»)
    r"^сучар",
    r"муда[кч]|^мудил|^мудозвон",
    r"(?<!ски)пид[оа]р|пидр|^педик(?:и|а|ов|у|ом)?$|педераст",  # не «скипидар», «педикюр»
    r"г[ао]ндон",
    r"шлюх|шалав",
    r"залуп",
    r"дроч",
    r"^(?:на|по|ни)?хер(?:а|у|ов|ня|ни|ню|ней|ово|овый|ова)?$",  # не «Херсон»
    r"говн|^жоп",
    r"^дебил|^идиот|^кретин|^ублюд|^выродок|^выродк|^гнид|^мраз[ьио]|^падл[аеоыу]",
    r"^урод(?:ы|ов|ам|ами|ах|а|у|ом|е|ина|ины|ец|ка|ки)?$",  # не «уродился» (урожай)
    r"^твар(?:ь|и|ей|ям|ями|ях)$",
    r"^чмо$|^чмошн",                                     # не «чмоки»
)]


def _collapse(s: str) -> str:
    """«хууууй» → «хуй», «ссука» → «сука»."""
    return re.sub(r"(.)\1+", r"\1", s)


def _translit(word: str) -> str:
    for pair, ru in _TRANSLIT_PAIRS:
        word = word.replace(pair, ru)
    out = []
    for i, ch in enumerate(word):
        if ch == "y":
            out.append("й" if i and word[i - 1] in _VOWELS else "ы")
        else:
            out.append(ch)
    return "".join(out).translate(_TRANSLIT)


def _variants(token: str) -> set:
    cands = {token}
    if not _CYR_ONLY.fullmatch(token):
        cands.add(token.translate(_LOOKALIKE))
        cands.add(_translit(token))
    return cands | {_collapse(c) for c in cands}


def _tokens(s: str) -> list:
    s = unicodedata.normalize("NFKC", s).lower().replace("ё", "е")
    # Диакритику, которой «украшают» буквы, убираем (й уже собрана NFKC в одну букву).
    s = "".join(ch for ch in unicodedata.normalize("NFD", s) if unicodedata.category(ch) != "Mn" or ch == "̆")
    s = unicodedata.normalize("NFC", s)
    s = _INVISIBLE.sub("", s)
    words = _TOKEN.findall(s)
    # «х у й», «п.и.з.д.а» — слово по буквам: склеиваем подряд идущие однобуквенные куски (от трёх).
    glued, run = [], []
    for w in words + [""]:
        if len(w) == 1:
            run.append(w)
            continue
        if len(run) >= 3:
            glued.append("".join(run))
        run = []
    return words + glued


def has_bad_words(s: str) -> bool:
    for token in _tokens(s):
        for cand in _variants(token):
            if any(p.search(cand) for p in _BAD):
                return True
    return False


# ───────────── Картинка ─────────────

_DATA_URL = re.compile(r"data:image/(jpeg|jpg|png|webp);base64,", re.IGNORECASE)
_SOF = {0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF}


def image_kind(data: bytes) -> str:
    """'jpg' | 'png' | 'webp' по магическим байтам, иначе ''."""
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return ""


def jpeg_size(data: bytes):
    """(ширина, высота) из SOF-маркера JPEG или None."""
    if data[:2] != b"\xff\xd8":
        return None
    i, n = 2, len(data)
    while i < n:
        if data[i] != 0xFF:
            return None
        while i < n and data[i] == 0xFF:  # заполнители 0xFF перед маркером
            i += 1
        if i >= n:
            return None
        marker = data[i]
        i += 1
        if marker in (0x01, 0xD8) or 0xD0 <= marker <= 0xD7:
            continue  # маркеры без длины
        if marker in (0xD9, 0xDA):
            return None  # конец картинки или начало данных, а размера так и не было
        if i + 2 > n:
            return None
        length = int.from_bytes(data[i:i + 2], "big")
        if length < 2:
            return None
        if marker in _SOF:
            if i + 7 > n:
                return None
            height = int.from_bytes(data[i + 3:i + 5], "big")
            width = int.from_bytes(data[i + 5:i + 7], "big")
            return width, height
        i += length
    return None


def png_size(data: bytes):
    """(ширина, высота) из IHDR или None."""
    if data[:8] != b"\x89PNG\r\n\x1a\n" or len(data) < 24 or data[12:16] != b"IHDR":
        return None
    return int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")


def square_ok(size) -> bool:
    """Квадрат (допуск 1%, минимум 2 px) со стороной 256..1024."""
    if not size:
        return False
    w, h = size
    if not (SIDE_MIN <= w <= SIDE_MAX and SIDE_MIN <= h <= SIDE_MAX):
        return False
    return abs(w - h) <= max(2, max(w, h) // 100)


def parse_photo(value) -> tuple:
    """data:URL → (байты, расширение). Бросает CheckError."""
    if not isinstance(value, str) or not value:
        raise CheckError(400, "photo", "Добавьте фото для шарика")
    m = _DATA_URL.match(value)
    if not m:
        raise CheckError(400, "photo_type", "Фото должно быть в формате JPEG, PNG или WEBP")
    b64 = re.sub(r"\s+", "", value[m.end():])
    # Грубая проверка до декодирования, чтобы не раскодировать заведомо большое.
    if len(b64) * 3 // 4 > PHOTO_MAX + 3:
        raise CheckError(413, "photo_size", "Фото слишком большое — до 500 КБ")
    try:
        data = base64.b64decode(b64, validate=True)
    except (binascii.Error, ValueError):
        raise CheckError(400, "photo_type", "Не удалось прочитать фото — попробуйте другое")
    if len(data) > PHOTO_MAX:
        raise CheckError(413, "photo_size", "Фото слишком большое — до 500 КБ")
    kind = image_kind(data)
    if not kind:
        raise CheckError(400, "photo_type", "Фото должно быть в формате JPEG, PNG или WEBP")
    if kind == "jpg":
        size = jpeg_size(data)
    elif kind == "png":
        size = png_size(data)
    else:
        size = None  # WEBP: проверяем только сигнатуру
    if kind != "webp" and not square_ok(size):
        raise CheckError(400, "photo_shape", "Фото должно быть квадратным, от 256 до 1024 точек по стороне")
    return data, kind


# ───────────── Поздравление целиком ─────────────


def validate_wish(data: dict) -> tuple:
    """
    Проверяет тело POST /api/elka/wish. Возвращает ({name, to, text, color}, байты фото, расширение)
    или бросает CheckError. Ловушку website проверяет сервис (боту отвечаем «ок» без сохранения).
    """
    elapsed = data.get("elapsed")
    if isinstance(elapsed, bool) or not isinstance(elapsed, (int, float)) or elapsed < MIN_FILL_MS:
        raise CheckError(400, "too_fast", "Слишком быстро — проверьте поздравление и отправьте ещё раз")

    name = clean_name(data.get("name") if isinstance(data.get("name"), str) else "")
    text = clean_text(data.get("text") if isinstance(data.get("text"), str) else "")
    color = data.get("color")

    to = clean_name(data.get("to") if isinstance(data.get("to"), str) else "")
    if len(to) > TO_MAX or (to and _letters(to) < 2):
        raise CheckError(400, "to", "«Кому» — до 60 символов")
    if not (NAME_MIN <= len(name) <= NAME_MAX) or _letters(name) < 2:
        raise CheckError(400, "name", "Имя — от 2 до 60 символов")
    if not (TEXT_MIN <= len(text) <= TEXT_MAX) or _letters(text) < 2:
        raise CheckError(400, "text", "Поздравление — от 3 до 280 символов")
    if color not in COLORS:
        raise CheckError(400, "color", "Выберите цвет шарика")
    if has_contacts(name) or has_contacts(text) or has_contacts(to):
        raise CheckError(400, "links", "Без ссылок, телефонов и @-ников — это поздравление, а не объявление 🙂")
    if has_bad_words(name) or has_bad_words(text) or has_bad_words(to):
        raise CheckError(400, "bad_words", BAD_WORDS_MESSAGE)

    photo, ext = parse_photo(data.get("photo"))
    return {"name": name, "to": to, "text": text, "color": color}, photo, ext
