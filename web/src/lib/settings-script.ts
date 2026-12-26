// Inline script for <head> (server-safe module): applies the saved text size, spacing and motion settings
// from localStorage before the first paint, so the page does not jump. Key and fields match src/lib/settings.ts.
export const EARLY_SCRIPT = `try{var s=JSON.parse(localStorage.getItem("pf_settings")||"{}"),h=document.documentElement;h.dataset.text=s.textSize||"md";h.dataset.density=s.density||"comfortable";h.dataset.motion=s.motion||"system"}catch(e){}`;
