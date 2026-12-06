import { handleInquiryRequest } from '../../inquiry/src/handler.mjs';
import { getContentVersion, loadPublicSnapshot, resolveSlugRedirect } from '../../shared/d1-store.mjs';
import { assetManifest as defaultManifest } from '../generated/asset-manifest.mjs';
import * as defaultSsr from '../generated/ssr-bundle.mjs';

const MEDIA_KEY_PATTERN = /^(works|exhibitions)\/[a-z0-9-]+\/[a-f0-9]{12}-(full|small|og|w[1-9]\d{1,3})\.(webp|jpg)$/;

function parseWorkSlugRoute(pathname) {
	const clean = pathname.replace(/\/+$/, '') || '/';
	const parts = clean.split('/').filter(Boolean);
	if (parts.length === 2 && parts[0] === 'galeria') {
		return { locale: 'ca', slug: parts[1], prefix: '/galeria/' };
	}
	if (parts.length === 3 && parts[0] === 'es' && parts[1] === 'galeria') {
		return { locale: 'es', slug: parts[2], prefix: '/es/galeria/' };
	}
	if (parts.length === 3 && parts[0] === 'en' && parts[1] === 'gallery') {
		return { locale: 'en', slug: parts[2], prefix: '/en/gallery/' };
	}
	if (parts.length === 3 && parts[0] === 'botiga' && parts[1] === 'article') {
		return { locale: 'ca', slug: parts[2], prefix: '/botiga/article/' };
	}
	if (parts.length === 4 && parts[0] === 'es' && parts[1] === 'tienda' && parts[2] === 'articulo') {
		return { locale: 'es', slug: parts[3], prefix: '/es/tienda/articulo/' };
	}
	if (parts.length === 4 && parts[0] === 'en' && parts[1] === 'shop' && parts[2] === 'article') {
		return { locale: 'en', slug: parts[3], prefix: '/en/shop/article/' };
	}
	return null;
}

function isStaticAssetPath(pathname) {
	return (
		pathname.startsWith('/assets/') ||
		pathname.startsWith('/images/') ||
		pathname.startsWith('/og/') ||
		pathname === '/sw.js' ||
		pathname === '/manifest.webmanifest' ||
		pathname.endsWith('.ico') ||
		pathname.endsWith('.png') ||
		pathname.endsWith('.svg') ||
		pathname.endsWith('.jpg') ||
		pathname.endsWith('.webp')
	);
}

function securityHtmlHeaders(csp) {
	return new Headers({
		'Content-Type': 'text/html; charset=utf-8',
		'Cache-Control': 'public, max-age=0, must-revalidate',
		'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
		'X-Content-Type-Options': 'nosniff',
		'Referrer-Policy': 'strict-origin-when-cross-origin',
		'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
		'Content-Security-Policy': csp,
	});
}

async function handleMediaRequest(request, env, key) {
	if (request.method !== 'GET' && request.method !== 'HEAD') {
		return new Response('Method Not Allowed', { status: 405 });
	}
	if (!MEDIA_KEY_PATTERN.test(key) || !env?.MEDIA || typeof env.MEDIA.get !== 'function') {
		return new Response('Not Found', { status: 404 });
	}
	const object = await env.MEDIA.get(key);
	if (!object) {
		return new Response('Not Found', { status: 404 });
	}
	const headers = new Headers({
		'Content-Type': key.endsWith('.jpg') ? 'image/jpeg' : 'image/webp',
		'Cache-Control': 'public, max-age=31536000, immutable',
		'X-Content-Type-Options': 'nosniff',
	});
	if (object.httpEtag) headers.set('ETag', object.httpEtag);
	if (request.method === 'HEAD') return new Response(null, { status: 200, headers });
	return new Response(object.body, { status: 200, headers });
}

export async function handleSiteRequest(request, env = {}, ctx = null, deps = {}) {
	const ssr = deps.ssr ?? defaultSsr;
	const manifest = deps.assetManifest ?? defaultManifest;
	const url = new URL(request.url);
	const pathname = url.pathname;

	if (pathname === '/api/inquiry' || pathname.startsWith('/api/')) {
		return handleInquiryRequest(request, env, deps);
	}

	if (pathname.startsWith('/media/')) {
		return handleMediaRequest(request, env, pathname.slice('/media/'.length));
	}

	if (isStaticAssetPath(pathname)) {
		return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not Found', { status: 404 });
	}

	if (pathname === '/robots.txt') {
		return new Response(ssr.buildRobotsTxt(url.origin), {
			status: 200,
			headers: {
				'Content-Type': 'text/plain; charset=utf-8',
				'Cache-Control': 'public, max-age=3600',
				'X-Content-Type-Options': 'nosniff',
			},
		});
	}

	if (pathname === '/sitemap-index.xml') {
		if (env.DB) {
			return new Response(ssr.buildSitemapIndexXml(url.origin), {
				status: 200,
				headers: {
					'Content-Type': 'application/xml; charset=utf-8',
					'Cache-Control': 'public, max-age=300',
					'X-Content-Type-Options': 'nosniff',
				},
			});
		}
		return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not Found', { status: 404 });
	}

	if (pathname === '/sitemap-0.xml') {
		if (env.DB) {
			const snapshot = await loadPublicSnapshot(env.DB);
			if (snapshot) {
				return new Response(ssr.buildSitemapXml(snapshot, url.origin), {
					status: 200,
					headers: {
						'Content-Type': 'application/xml; charset=utf-8',
						'Cache-Control': 'public, max-age=60',
						'X-Content-Type-Options': 'nosniff',
					},
				});
			}
		}
		return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not Found', { status: 404 });
	}

	if (env.DB && (request.method === 'GET' || request.method === 'HEAD')) {
		const workSlugInfo = parseWorkSlugRoute(pathname);
		if (workSlugInfo) {
			const redirectSlug = await resolveSlugRedirect(env.DB, 'work', workSlugInfo.locale, workSlugInfo.slug);
			if (redirectSlug && redirectSlug !== workSlugInfo.slug) {
				const target = `${url.origin}${workSlugInfo.prefix}${redirectSlug}/`;
				return new Response(null, {
					status: 301,
					headers: {
						Location: target,
						'Cache-Control': 'public, max-age=300',
					},
				});
			}
		}

		const version = await getContentVersion(env.DB);
		const edgeCache = deps.cache !== undefined ? deps.cache : globalThis.caches?.default ?? null;
		const cacheKey = edgeCache
			? new Request(`${url.origin}/__ssr_cache/v${version}${pathname}`)
			: null;

		if (request.method === 'GET' && edgeCache && cacheKey) {
			const cached = await edgeCache.match(cacheKey);
			if (cached) {
				const hitHeaders = new Headers(cached.headers);
				hitHeaders.set('Cache-Control', 'public, max-age=0, must-revalidate');
				return new Response(cached.body, {
					status: cached.status,
					statusText: cached.statusText,
					headers: hitHeaders,
				});
			}
		}

		const snapshot = await loadPublicSnapshot(env.DB);
		if (snapshot) {
			const putCacheKey = edgeCache
				? new Request(`${url.origin}/__ssr_cache/v${snapshot.version}${pathname}`)
				: null;

			const { status, html } = ssr.renderDocument({
				pathname,
				snapshot,
				js: manifest.js,
				css: manifest.css,
				siteOrigin: url.origin,
			});

			const headers = securityHtmlHeaders(manifest.csp);
			if (status === 404) {
				headers.set('X-Robots-Tag', 'noindex, follow');
			}
			const response =
				request.method === 'HEAD'
					? new Response(null, { status, headers })
					: new Response(html, { status, headers });

			if (request.method === 'GET' && status === 200 && edgeCache && putCacheKey) {
				const cacheHeaders = new Headers(headers);
				cacheHeaders.set('Cache-Control', 'public, max-age=3600');
				const cacheResponse = new Response(html, { status, headers: cacheHeaders });
				const cacheWrite = edgeCache.put(putCacheKey, cacheResponse);
				if (ctx?.waitUntil) ctx.waitUntil(cacheWrite);
				else await cacheWrite;
			}

			return response;
		}
	}

	return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not Found', { status: 404 });
}
