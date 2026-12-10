import { getPublicSiteOrigin, requestJson, setCsrfToken, setPublicSiteOrigin } from './http';
import type { AdminSessionState } from './types';

export async function getSession(): Promise<AdminSessionState> {
	const res = await fetch('/api/admin/auth/me', { credentials: 'same-origin' });
	const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
	if (res.status === 503) {
		setCsrfToken(null);
		return {
			configured: false,
			error: String(data.error ?? 'admin_auth_not_configured'),
		};
	}
	if (!res.ok) {
		throw new Error(String(data.error ?? `Error HTTP ${res.status}`));
	}
	if (data.authenticated === true) {
		setCsrfToken(typeof data.csrfToken === 'string' ? data.csrfToken : null);
		if (typeof data.publicSiteOrigin === 'string' && data.publicSiteOrigin) {
			setPublicSiteOrigin(data.publicSiteOrigin);
		}
		return {
			configured: true,
			authenticated: true,
			email: String(data.email ?? 'admin'),
			method: data.method === 'cf_access' ? 'cf_access' : 'session',
			publicSiteOrigin: getPublicSiteOrigin(),
		};
	}
	setCsrfToken(null);
	return {
		configured: true,
		authenticated: false,
		methods: (data.methods as { cfAccess: boolean; passwordAuth: boolean }) ?? {
			cfAccess: false,
			passwordAuth: true,
		},
		turnstileSiteKey: typeof data.turnstileSiteKey === 'string' ? data.turnstileSiteKey : '',
	};
}

export async function login(email: string, password: string, turnstileToken?: string): Promise<void> {
	const data = await requestJson<{ ok: boolean; csrfToken?: string }>('/api/admin/auth/login', {
		method: 'POST',
		body: JSON.stringify({ email, password, turnstileToken: turnstileToken || undefined }),
	});
	setCsrfToken(data.csrfToken ?? null);
}

export async function logout(): Promise<void> {
	await requestJson('/api/admin/auth/logout', { method: 'POST', body: JSON.stringify({}) });
	setCsrfToken(null);
}
