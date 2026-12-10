import type { ContentImage } from '@/lib/content';

let currentCsrfToken: string | null = null;
let currentPublicSiteOrigin = 'https://nautilusceramica.com';

export function setCsrfToken(token: string | null): void {
	currentCsrfToken = token;
}

export function setPublicSiteOrigin(origin: string): void {
	if (origin) currentPublicSiteOrigin = origin;
}

export function getPublicSiteOrigin(): string {
	return currentPublicSiteOrigin;
}

export function previewImageSrc(image: ContentImage): string {
	if (image.source === 'r2' && image.r2Key) {
		return `/api/admin/media/${image.r2Key}`;
	}
	return `${currentPublicSiteOrigin}/images/${image.file}.webp`;
}

export async function requestJson<T>(url: string, init: RequestInit = {}): Promise<T> {
	const headers = new Headers(init.headers);
	const method = (init.method ?? 'GET').toUpperCase();
	if (method !== 'GET' && method !== 'HEAD' && currentCsrfToken) {
		headers.set('X-CSRF-Token', currentCsrfToken);
	}
	if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
		headers.set('Content-Type', 'application/json');
	}

	const res = await fetch(url, {
		...init,
		headers,
		credentials: 'same-origin',
	});

	const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
	if (!res.ok) {
		const errMsg =
			typeof data?.error === 'string' && data.error ? data.error : `Error HTTP ${res.status}`;
		const error = new Error(errMsg) as Error & { status?: number };
		error.status = res.status;
		throw error;
	}
	return data as T;
}
