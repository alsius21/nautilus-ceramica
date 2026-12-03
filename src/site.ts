const defaultSiteUrl = 'https://alsius21.github.io/nautilus-ceramica/';

export function resolveSiteUrl(value?: string): URL {
	const url = new URL(value || defaultSiteUrl);
	url.pathname = `${url.pathname.replace(/\/+$/, '')}/`;
	return url;
}

export const siteUrl = resolveSiteUrl(
	import.meta.env?.VITE_SITE_URL ?? (typeof process !== 'undefined' ? process.env.VITE_SITE_URL : undefined),
);
