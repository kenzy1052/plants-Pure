import { useSyncExternalStore } from "react";

/** Desktop navigation style. Mobile and tablet always use the header + menu overlay. */
export type NavMode = "dock" | "top";

export const NAV_MODE_KEY = "pp-nav-mode";
const EVENT = "pp-nav-mode-change";

/**
 * Inline script run before paint: puts the saved mode on <html data-nav> so CSS shows the
 * right navigation on the first frame. First-time visitors get the floating dock.
 */
export const navBootScript = `(function(){var m='dock';try{if(localStorage.getItem('${NAV_MODE_KEY}')==='top')m='top'}catch(e){}document.documentElement.dataset.nav=m})();`;

function read(): NavMode {
  if (typeof document === "undefined") return "dock";
  return document.documentElement.dataset["nav"] === "top" ? "top" : "dock";
}

export function setNavMode(mode: NavMode) {
  document.documentElement.dataset["nav"] = mode;
  try {
    localStorage.setItem(NAV_MODE_KEY, mode);
  } catch {
    /* storage unavailable: the choice lasts for this visit only */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

/** Current desktop navigation mode ("dock" during server render). */
export function useNavMode(): NavMode {
  return useSyncExternalStore(subscribe, read, () => "dock");
}
