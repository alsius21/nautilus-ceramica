import React, { useSyncExternalStore } from 'react';
import { t, type Locale } from './i18n';
import { getActiveTheme, subscribeToTheme, toggleTheme } from './theme';

const getServerTheme = () => 'light' as const;

export function ThemeControl({ locale }: { locale: Locale }) {
	const theme = useSyncExternalStore(subscribeToTheme, getActiveTheme, getServerTheme);
	return (
		<button className="theme-control" type="button" aria-label={t(locale, 'theme.dark')} aria-pressed={theme === 'dark'} onClick={toggleTheme}>
			<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
				<g className="theme-sun">
					<circle cx="12" cy="12" r="4" />
					<path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42m0-14.14-1.42 1.42M6.35 17.65l-1.42 1.42" />
				</g>
				<path className="theme-moon" d="M20.8 15.1A8.8 8.8 0 0 1 8.9 3.2a9 9 0 1 0 11.9 11.9Z" />
			</svg>
		</button>
	);
}
