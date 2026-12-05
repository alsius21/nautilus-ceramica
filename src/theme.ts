export const themeStorageKey = 'nautilus-theme';
export const themeChangeEvent = 'nautilus-theme-change';
export const lightThemeColor = '#f1ede4';
export const darkThemeColor = '#1d2420';

type Theme = 'light' | 'dark';

export function getActiveTheme(): Theme {
	return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function subscribeToTheme(listener: () => void) {
	window.addEventListener(themeChangeEvent, listener);
	return () => window.removeEventListener(themeChangeEvent, listener);
}

export function toggleTheme() {
	const theme = getActiveTheme() === 'dark' ? 'light' : 'dark';
	const root = document.documentElement;
	root.dataset.themePreference = theme;
	root.dataset.theme = theme;
	const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
	if (meta) meta.content = theme === 'dark' ? darkThemeColor : lightThemeColor;
	try {
		localStorage.setItem(themeStorageKey, theme);
	} catch { /* The theme can still change in this tab. */ }
	window.dispatchEvent(new Event(themeChangeEvent));
}

// Runs in the document head so the preferred palette is applied before the CSS loads.
export const themeBootstrap = `(() => {
	const root = document.documentElement;
	const system = matchMedia('(prefers-color-scheme: dark)');
	const meta = document.querySelector('meta[name="theme-color"]');
	function apply() {
		const preference = root.dataset.themePreference;
		const dark = preference === 'dark' || (preference === 'system' && system.matches);
		root.dataset.theme = dark ? 'dark' : 'light';
		if (meta) meta.content = dark ? '${darkThemeColor}' : '${lightThemeColor}';
		window.dispatchEvent(new Event('${themeChangeEvent}'));
	}
	function read() {
		let stored;
		try { stored = localStorage.getItem('${themeStorageKey}'); } catch {}
		root.dataset.themePreference = stored === 'dark' || stored === 'light' ? stored : 'system';
		apply();
	}
	read();
	system.addEventListener('change', apply);
	window.addEventListener('storage', (event) => {
		if (event.key === '${themeStorageKey}' || event.key === null) read();
	});
})();`;
