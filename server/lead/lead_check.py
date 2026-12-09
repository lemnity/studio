"""Проверка, что заявка живая: контакт настоящий, имя и сообщение не мусор.

Цель «Заявка» в Метрике срабатывает только когда сервер принял заявку, а Директ на стратегии
«оплата за конверсии» списывает деньги именно за эту цель. Поэтому мусор вроде 9999999999,
test@test.ru или «asd» отклоняем здесь: за него не будет ни цели, ни списания.
Правила живут только здесь: сайт показывает посетителю ошибку по коду из ответа (error: name/contact/message).
"""

import re

EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}")
# Telegram: @username или t.me/username — 5–32 символа, начинается с буквы.
TG = re.compile(r"(?:t\.me/|telegram\.me/|@)([A-Za-z][A-Za-z0-9_]{4,31})\b")
PHONE = re.compile(r"\+?\d[\d\s().-]{7,}\d")

JUNK_WORDS = {
    "test", "tests", "testtest", "тест", "asd", "asdf", "asdasd", "qwe", "qwerty", "йцу", "йцукен", "фыв", "фыва",
    "aaa", "xxx", "zzz", "admin", "user", "example", "sample", "none", "null", "nan", "нет", "no",
}
JUNK_DOMAINS = {"example.com", "example.ru", "test.com", "test.ru", "mail.test", "asd.ru", "asd.com", "qwe.ru"}
SEQUENCES = ("01234567890123456789", "98765432109876543210")


def _junk_word(s: str) -> bool:
    s = s.strip().lower()
    return s in JUNK_WORDS or (len(s) >= 3 and len(set(s)) == 1)


def phone_ok(raw: str) -> bool:
    digits = re.sub(r"\D", "", raw)
    if not 10 <= len(digits) <= 15:
        return False
    # Российский номер: 8XXXXXXXXXX / 7XXXXXXXXXX / XXXXXXXXXX → 10 цифр после кода страны.
    national = digits[1:] if len(digits) == 11 and digits[0] in "78" else digits
    if len(national) == 10 and national[0] not in "3489":
        return False  # коды российских номеров начинаются с 3, 4, 8 или 9
    if len(set(national)) <= 2:
        return False  # 9999999999, 9000000000, 1212121212
    if re.search(r"(\d)\1{5,}", national):
        return False  # шесть одинаковых цифр подряд: 9120000000
    if any(national[:7] in seq for seq in SEQUENCES):
        return False  # 1234567…, 9876543…
    return True


def email_ok(raw: str) -> bool:
    if not EMAIL.fullmatch(raw.strip()):
        return False
    local, domain = raw.strip().lower().rsplit("@", 1)
    return domain not in JUNK_DOMAINS and not _junk_word(local) and not _junk_word(domain.split(".")[0])


def contact_ok(contact: str) -> bool:
    """В строке есть хотя бы один настоящий способ связи: телефон, email или Telegram."""
    text = contact.strip()
    if not text:
        return False
    if any(email_ok(m.group(0)) for m in EMAIL.finditer(text)):
        return True
    # Ники ищем в строке без email: иначе «@asd» из «x@asd.ru» сошёл бы за Telegram.
    if any(not _junk_word(m.group(1)) for m in TG.finditer(EMAIL.sub(" ", text))):
        return True
    # Telegram-ник без @ — только если вся строка похожа на ник.
    if re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{4,31}", text) and not _junk_word(text):
        return True
    return any(phone_ok(m.group(0)) for m in PHONE.finditer(text))


def name_ok(name: str) -> bool:
    letters = re.sub(r"[^A-Za-zА-Яа-яЁёҲҳҶҷӢӣҚқӮӯҒғ]", "", name)
    return len(letters) >= 2 and not _junk_word(letters)


def message_ok(message: str) -> bool:
    letters = re.sub(r"[^A-Za-zА-Яа-яЁёҲҳҶҷӢӣҚқӮӯҒғ]", "", message)
    return len(message.strip()) >= 10 and len(letters) >= 5 and len(set(letters.lower())) >= 4
