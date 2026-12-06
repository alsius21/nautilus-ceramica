import { defineConfig } from 'vite-plus';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { resolveSiteUrl } from './src/site.ts';

function readBuiltVersion(outDir: string) {
	try {
		return JSON.parse(fs.readFileSync(path.join(outDir, '.vite', 'version.json'), 'utf8')) as {
			version?: string;
			detail?: string;
		};
	} catch {
		return {};
	}
}

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, import.meta.dirname, '');
	const versionMeta = readBuiltVersion(path.resolve(import.meta.dirname, './dist'));
	return {
		root: import.meta.dirname,
		base: resolveSiteUrl(env.VITE_SITE_URL).pathname,
		publicDir: false,
		plugins: [react()],
		define: {
			'import.meta.env.PUBLIC_SHOP_ENABLED': JSON.stringify(env.PUBLIC_SHOP_ENABLED ?? ''),
			'import.meta.env.PUBLIC_INQUIRY_ENDPOINT': JSON.stringify(env.PUBLIC_INQUIRY_ENDPOINT ?? ''),
			'import.meta.env.PUBLIC_FORMSPREE_ENDPOINT': JSON.stringify(env.PUBLIC_FORMSPREE_ENDPOINT ?? ''),
			'import.meta.env.PUBLIC_TURNSTILE_SITE_KEY': JSON.stringify(env.PUBLIC_TURNSTILE_SITE_KEY ?? ''),
			'import.meta.env.PUBLIC_APP_VERSION': JSON.stringify(versionMeta.version ?? env.PUBLIC_APP_VERSION ?? 'v1.0.0'),
			'import.meta.env.PUBLIC_APP_VERSION_DETAIL': JSON.stringify(versionMeta.detail ?? env.PUBLIC_APP_VERSION_DETAIL ?? 'v1.0.0'),
		},
		resolve: {
			alias: { '@': path.resolve(import.meta.dirname, './src') },
			conditions: ['workerd', 'worker', 'browser', 'module', 'import'],
		},
		ssr: {
			target: 'webworker',
			noExternal: true,
		},
		build: {
			outDir: path.resolve(import.meta.dirname, './workers/site/generated'),
			emptyOutDir: false,
			copyPublicDir: false,
			ssr: path.resolve(import.meta.dirname, './src/ssr-worker.tsx'),
			rollupOptions: {
				output: {
					entryFileNames: 'ssr-bundle.mjs',
					format: 'es',
				},
			},
		},
	};
});
