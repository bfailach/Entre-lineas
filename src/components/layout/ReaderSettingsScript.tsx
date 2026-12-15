/**
 * Applies saved reader settings before first paint so there is no flash.
 * Settings live in localStorage ("el-reader") and are mirrored to the account.
 */
export const READER_KEY = "el-reader";

const script = `(function(){try{var s=JSON.parse(localStorage.getItem("${READER_KEY}")||"{}");var d=document.documentElement;
if(s.textScale)d.style.setProperty("--text-scale",Math.min(200,Math.max(80,+s.textScale))+"%");
if(s.highContrast)d.dataset.contrast="high";if(s.dyslexiaFont)d.dataset.dyslexia="true";if(s.reduceMotion)d.dataset.motion="reduce";}catch(e){}})();`;

export function ReaderSettingsScript() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
