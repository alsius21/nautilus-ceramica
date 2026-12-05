import { defineConfig } from 'vite-plus';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { resolveSiteUrl } from './src/site.ts';
import viteContentEditor from './tools/vite-content-editor.mjs';
import { lightThemeColor, themeBootstrap } from './src/theme';

function computeVersionInfo(mode: string) {
	const pkg = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, './package.json'), 'utf8')) as { version?: string };
	const pkgVersion = pkg.version ?? '1.0.0';
	let shortSha = 'local';
	try {
		shortSha = execSync('git rev-parse --short HEAD', { cwd: import.meta.dirname, stdio: ['ignore', 'pipe', 'ignore'] })
			.toString()
			.trim();
	} catch { /* Non-git environment fallback. */ }

	const now = new Date();
	const pad = (n: number) => String(n).padStart(2, '0');
	const stamp = `${String(now.getFullYear()).slice(-2)}${pad(now.getMonth() + 1)}${pad(now.getDate())}.${pad(now.getHours())}${pad(now.getMinutes())}`;
	const version = mode === 'production' ? `v${pkgVersion} · ${stamp}` : `v${pkgVersion}-dev · ${shortSha}`;
	const detail = `v${pkgVersion} (${shortSha} · ${now.toISOString().slice(0, 16).replace('T', ' ')} UTC)`;
	return { version, detail };
}

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, import.meta.dirname, '');
	const versionInfo = computeVersionInfo(mode);
	const outDir = path.resolve(import.meta.dirname, './dist');

	return {
		root: import.meta.dirname,
		base: resolveSiteUrl(env.VITE_SITE_URL).pathname,
		publicDir: path.resolve(import.meta.dirname, './public'),
		plugins: [
			viteContentEditor(),
			react(),
			{
				name: 'nautilus-theme',
				transformIndexHtml: () => [
					{ tag: 'meta', attrs: { name: 'theme-color', content: lightThemeColor }, injectTo: 'head' },
					{ tag: 'script', children: themeBootstrap, injectTo: 'head' },
				],
				writeBundle() {
					const metaDir = path.join(outDir, '.vite');
					fs.mkdirSync(metaDir, { recursive: true });
					fs.writeFileSync(path.join(metaDir, 'version.json'), JSON.stringify(versionInfo), 'utf8');
				},
			},
		],
		define: {
			'import.meta.env.PUBLIC_SHOP_ENABLED': JSON.stringify(env.PUBLIC_SHOP_ENABLED ?? ''),
			'import.meta.env.PUBLIC_INQUIRY_ENDPOINT': JSON.stringify(env.PUBLIC_INQUIRY_ENDPOINT ?? ''),
			'import.meta.env.PUBLIC_FORMSPREE_ENDPOINT': JSON.stringify(env.PUBLIC_FORMSPREE_ENDPOINT ?? ''),
			'import.meta.env.PUBLIC_TURNSTILE_SITE_KEY': JSON.stringify(env.PUBLIC_TURNSTILE_SITE_KEY ?? ''),
			'import.meta.env.PUBLIC_APP_VERSION': JSON.stringify(versionInfo.version),
			'import.meta.env.PUBLIC_APP_VERSION_DETAIL': JSON.stringify(versionInfo.detail),
		},
		resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
		server: {
			proxy: {
				'/api': 'http://127.0.0.1:8787',
			},
		},
		build: {
			outDir,
			emptyOutDir: true,
			manifest: true,
			rollupOptions: {
				output: {
					entryFileNames: 'assets/[name]-[hash].js',
					chunkFileNames: 'assets/[name]-[hash].js',
					assetFileNames: 'assets/[name]-[hash][extname]',
				},
			},
		},
	};
});
