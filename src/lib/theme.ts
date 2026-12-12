export const themeStorageKey = "odontobrain-theme";

export const initializeTheme =
  "try { document.documentElement.classList.toggle('dark', localStorage.getItem(" +
  JSON.stringify(themeStorageKey) + ") === 'dark'); } catch {}";
