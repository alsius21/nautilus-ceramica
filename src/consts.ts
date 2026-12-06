export const BRAND_NAME = 'nautilusceramica';

function readEnv(key: string): string {
	const metaEnv = (import.meta.env as Record<string, string | undefined> | undefined)?.[key];
	const nodeEnv = typeof process !== 'undefined' ? process.env[key] : undefined;
	return (metaEnv ?? nodeEnv ?? '').trim();
}

/**
 * Feature flag for shop (botiga).
 * `PUBLIC_SHOP_ENABLED=false` forcibly disables commerce UI at build time;
 * otherwise runtime `studio.shopEnabled` controls visibility.
 */
const rawShopFlag = readEnv('PUBLIC_SHOP_ENABLED').toLowerCase();
export const SHOP_DISABLED_BY_ENV = rawShopFlag === 'false';
export const SHOP_ENABLED = !SHOP_DISABLED_BY_ENV;

/**
 * HTTP POST endpoint that receives piece inquiry submissions (same-origin `/api/inquiry` on Cloudflare).
 * Falls back to `PUBLIC_FORMSPREE_ENDPOINT` only if explicitly configured.
 */
export const INQUIRY_ENDPOINT =
	readEnv('PUBLIC_INQUIRY_ENDPOINT') || readEnv('PUBLIC_FORMSPREE_ENDPOINT') || '/api/inquiry';

/**
 * Public Cloudflare Turnstile site key. When empty, client-side widget rendering is skipped.
 */
export const TURNSTILE_SITE_KEY = readEnv('PUBLIC_TURNSTILE_SITE_KEY');

/**
 * Build version label synced between Vite client bundle and SSR prerender.
 */
export const APP_VERSION = readEnv('PUBLIC_APP_VERSION') || 'v1.0.0';
export const APP_VERSION_DETAIL = readEnv('PUBLIC_APP_VERSION_DETAIL') || APP_VERSION;
