/**
 * Минимальный типограф для текстов страницы: не даёт коротким словам и разделителям повиснуть
 * в конце строки. Применяется к подписям и контенту один раз в StudioLocaleProvider, поэтому
 * тексты в studio-i18n / studio-content пишем обычными пробелами.
 *
 * Правила:
 * - после кириллических слов из 1–2 букв (предлоги, союзы, частицы: «в», «и», «на», «не»)
 *   и после трёхбуквенных предлогов («для», «под», «без»…) — неразрывный пробел;
 * - перед тире и средней точкой-разделителем («Сайты · UI») — неразрывный пробел.
 *
 * Разбивка текста на слова для анимаций (studio-page, studio-effects, studio-wow) режет только по
 * обычным пробелам (BREAKING_SPACE*), поэтому склеенные слова остаются вместе.
 */

const NBSP = "\u00A0";

/** Пробельные символы, кроме неразрывного пробела: по ним анимации делят текст на слова. */
export const BREAKING_SPACE = /[^\S\u00A0]+/;
export const BREAKING_SPACE_SPLIT = /([^\S\u00A0]+)/;
export const ONLY_BREAKING_SPACE = /^[^\S\u00A0]+$/;

const SHORT_WORD = /(?<=^|[\s(«„"'\u00A0—–-])([а-яёәғӣқӯҳҷ]{1,2}|без|для|над|под|при|про|обо|ото) +/giu;
const BEFORE_DASH = / +(?=[—–] )/g;
const BEFORE_DOT = / +(?=· )/g;

export function typo(text: string): string {
  return text.replace(SHORT_WORD, `$1${NBSP}`).replace(BEFORE_DASH, NBSP).replace(BEFORE_DOT, NBSP);
}

/** Прогоняет через typo() все строки объекта: массивы и простые объекты обходит, остальное (функции, числа) оставляет. */
export function typoDeep<T>(value: T): T {
  if (typeof value === "string") return typo(value) as T;
  if (Array.isArray(value)) return value.map(typoDeep) as T;
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = typoDeep(v);
    return out as T;
  }
  return value;
}
