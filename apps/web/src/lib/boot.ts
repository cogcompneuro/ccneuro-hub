/**
 * Settings applied by an inline script before first paint (see the root layout), so nothing
 * flashes. Kept out of "use client" files: a server component importing a value from one
 * receives a client reference, not the string.
 */
export const SIDEBAR_KEY = "ccn-sidebar";
/** Light unless the reader chose dark; the device setting is not followed. */
export const THEME_KEY = "ccn-theme";

export const bootScript = `try{var d=document.documentElement;if(localStorage.getItem("${SIDEBAR_KEY}")==="collapsed")d.dataset.sidebar="collapsed";if(localStorage.getItem("${THEME_KEY}")==="dark")d.dataset.theme="dark"}catch(e){}`;
