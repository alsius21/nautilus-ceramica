import { useCallback, useRef, useState, useSyncExternalStore } from 'react';
import type { Locale } from '@/i18n';

type TurnstileRenderOptions = {
	sitekey: string;
	theme?: 'light' | 'dark' | 'auto';
	size?: 'normal' | 'flexible' | 'compact';
	appearance?: 'always' | 'execute' | 'interaction-only';
	language?: string;
	callback?: (token: string) => void;
	'expired-callback'?: () => void;
	'error-callback'?: () => void;
	'before-interactive-callback'?: () => void;
	'after-interactive-callback'?: () => void;
};

type TurnstileApi = {
	render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
	reset: (widgetId?: string) => void;
	remove: (widgetId?: string) => void;
};

declare global {
	interface Window {
		turnstile?: TurnstileApi;
	}
}

const TURNSTILE_SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let turnstileScriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
	if (typeof window === 'undefined') return Promise.reject(new Error('ssr'));
	if (window.turnstile) return Promise.resolve(window.turnstile);
	if (turnstileScriptPromise) return turnstileScriptPromise;
	turnstileScriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
		const existing = document.querySelector<HTMLScriptElement>(`script[src="${TURNSTILE_SCRIPT_SRC}"]`);
		const script = existing ?? document.createElement('script');
		const cleanup = () => {
			script.removeEventListener('load', onLoad);
			script.removeEventListener('error', onError);
		};
		const onLoad = () => {
			cleanup();
			if (window.turnstile) resolve(window.turnstile);
			else {
				turnstileScriptPromise = null;
				reject(new Error('turnstile_missing'));
			}
		};
		const onError = () => {
			cleanup();
			turnstileScriptPromise = null;
			reject(new Error('turnstile_load_failed'));
		};
		script.addEventListener('load', onLoad);
		script.addEventListener('error', onError);
		if (!existing) {
			script.src = TURNSTILE_SCRIPT_SRC;
			script.async = true;
			script.defer = true;
			document.head.appendChild(script);
		}
	});
	return turnstileScriptPromise;
}

function subscribeDocumentTheme(onStoreChange: () => void): () => void {
	if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
		return () => {};
	}
	const observer = new MutationObserver(onStoreChange);
	observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
	return () => observer.disconnect();
}

function getDocumentThemeSnapshot(): 'light' | 'dark' {
	if (typeof document === 'undefined') return 'light';
	return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function getDocumentThemeServerSnapshot(): 'light' | 'dark' {
	return 'light';
}

export function useTurnstile({
	siteKey,
	locale,
	shouldActivate,
}: {
	siteKey: string;
	locale: Locale;
	shouldActivate: boolean;
}) {
	const [interacted, setInteracted] = useState(
		() => typeof window !== 'undefined' && window.location.hostname !== '127.0.0.1',
	);
	const [token, setToken] = useState('');
	const theme = useSyncExternalStore(
		subscribeDocumentTheme,
		getDocumentThemeSnapshot,
		getDocumentThemeServerSnapshot,
	);
	const widgetIdRef = useRef<string | null>(null);
	const tokenWaitersRef = useRef<Array<(tok: string) => void>>([]);
	const tokenRef = useRef(token);
	tokenRef.current = token;

	const shouldLoad = Boolean(siteKey) && (shouldActivate || interacted);

	const resolveWaiters = useCallback((resolvedToken: string) => {
		const pending = tokenWaitersRef.current.splice(0);
		for (const waiter of pending) waiter(resolvedToken);
	}, []);

	const containerRef = useCallback(
		(container: HTMLDivElement | null) => {
			if (!container || !shouldLoad) return;
			let cancelled = false;

			loadTurnstile()
				.then((api) => {
					if (cancelled || !container.isConnected) return;
					if (widgetIdRef.current) {
						api.remove(widgetIdRef.current);
						widgetIdRef.current = null;
					}
					setToken('');
					widgetIdRef.current = api.render(container, {
						sitekey: siteKey,
						theme,
						size: 'flexible',
						appearance: 'always',
						language: locale === 'en' ? 'en' : 'es',
						callback: (nextToken) => {
							if (cancelled) return;
							setToken(nextToken);
							resolveWaiters(nextToken);
						},
						'expired-callback': () => {
							if (!cancelled) setToken('');
						},
						'error-callback': () => {
							if (!cancelled) {
								setToken('');
								resolveWaiters('');
							}
						},
					});
				})
				.catch(() => {
					if (!cancelled) {
						setToken('');
						resolveWaiters('');
					}
				});

			return () => {
				cancelled = true;
				resolveWaiters('');
				if (widgetIdRef.current && window.turnstile) {
					window.turnstile.remove(widgetIdRef.current);
					widgetIdRef.current = null;
				}
			};
		},
		[shouldLoad, siteKey, theme, locale, resolveWaiters],
	);

	const reset = useCallback(() => {
		setToken('');
		if (widgetIdRef.current && window.turnstile) {
			window.turnstile.reset(widgetIdRef.current);
		}
	}, []);

	const waitForToken = useCallback(
		() =>
			new Promise<string>((resolve) => {
				if (tokenRef.current) {
					resolve(tokenRef.current);
					return;
				}
				const timer = window.setTimeout(() => {
					tokenWaitersRef.current = tokenWaitersRef.current.filter((fn) => fn !== done);
					resolve('');
				}, 3500);
				const done = (nextToken: string) => {
					window.clearTimeout(timer);
					resolve(nextToken);
				};
				tokenWaitersRef.current.push(done);
			}),
		[],
	);

	return {
		containerRef,
		token,
		markInteracted: useCallback(() => setInteracted(true), []),
		reset,
		waitForToken,
	};
}
