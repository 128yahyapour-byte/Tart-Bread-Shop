/**
 * تنظیم تم پیش از اولین رنگ‌آمیزی تا هیچ پرش روشن/تاریکی دیده نشود.
 * دارک‌مود پیش‌فرض است؛ اگر کاربر حالت روشن را ذخیره کرده باشد همان اعمال می‌شود.
 */
export default function ThemeInit() {
  const code =
    '(function(){try{var t=window.localStorage.getItem("tart-theme");document.documentElement.setAttribute("data-theme",t==="light"?"light":"dark")}catch(e){document.documentElement.setAttribute("data-theme","dark")}})();';
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
