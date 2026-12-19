/**
 * Константы заставки «Студии Леммус». Отдельный модуль БЕЗ "use client": скрипт подключает серверная
 * страница app/studio/page.tsx, а импорт значения из клиентского модуля вернул бы в серверный
 * компонент клиентскую ссылку вместо строки.
 */

/**
 * Заставка показывается один раз за сессию вкладки (флаг в sessionStorage): повторный заход и переходы
 * между страницами её не видят. Пропускается и при prefers-reduced-motion.
 */
export const STUDIO_INTRO_ATTR = "data-st-intro";
/** Ключ sessionStorage: заставку в этой вкладке уже показали. */
export const STUDIO_INTRO_SEEN_KEY = "lemmus_intro_seen";

/**
 * Решение «показывать ли заставку» принимается ДО первой отрисовки: скрипт стоит в разметке перед
 * контентом и ставит атрибут на `<html>`, а CSS показывает заставку только при `play`. Иначе
 * повторный посетитель видел бы вспышку чёрного экрана до гидрации, а первый — сначала пустую
 * страницу, потом заставку. Без JS заставки нет вовсе (по умолчанию она скрыта).
 */
export const STUDIO_INTRO_BOOT_SCRIPT = `(function(){var d=document.documentElement;try{var r=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;var k="${STUDIO_INTRO_SEEN_KEY}",s=window.sessionStorage;var seen=s.getItem(k);if(!seen)s.setItem(k,"1");d.setAttribute("${STUDIO_INTRO_ATTR}",r||seen?"skip":"play");}catch(e){d.setAttribute("${STUDIO_INTRO_ATTR}","skip");}})();`;
