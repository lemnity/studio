import Script from "next/script";

import { AD_SOURCE_KEY } from "./studio-content";

/**
 * Запоминает источник первого захода в сессии: utm_source/medium/campaign/content/term и yclid.
 * Директ дописывает их в ссылку объявления, посетитель потом ходит по сайту — а в заявку
 * всё равно попадёт, с какой кампании и по какому запросу он пришёл.
 */
const ATTRIBUTION = `(function(){try{var p=new URLSearchParams(location.search),k=["utm_source","utm_medium","utm_campaign","utm_content","utm_term","yclid"],o={},n=0;k.forEach(function(x){var v=p.get(x);if(v){o[x]=v.slice(0,120);n++}});if(n&&!sessionStorage.getItem("${AD_SOURCE_KEY}"))sessionStorage.setItem("${AD_SOURCE_KEY}",JSON.stringify(o))}catch(e){}})();`;

/**
 * Источник визита (UTM, yclid) запоминается всегда — он уходит в заявку. Сам счётчик Яндекс Метрики
 * подключает StudioConsent (studio-consent.tsx) только после согласия на аналитические cookie.
 * Цели: lead (отправлена форма, см. Contact в studio-page.tsx), brief_open, brief_kp, click_tg, click_email, click_phone.
 */
export function StudioMetrika() {
  return (
    <Script id="ad-source" strategy="afterInteractive">
      {ATTRIBUTION}
    </Script>
  );
}
