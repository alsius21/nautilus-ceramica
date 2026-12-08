import { defineConfig } from 'vite-plus';
import { loadEnv } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, import.meta.dirname, '');
	const outDir = path.resolve(import.meta.dirname, './dist-admin');

	return {
		root: import.meta.dirname,
		base: '/',
		publicDir: false,
		plugins: [
			react(),
			tailwindcss(),
			{
				name: 'nautilus-admin-output',
				configureServer(server) {
					server.middlewares.use((req, _res, next) => {
						if (req.url === '/preview.html' || req.url === '/preview') {
							req.url = '/admin-preview.html';
						}
						next();
					});
				},
				closeBundle() {
					fs.mkdirSync(outDir, { recursive: true });
					const adminHtml = path.join(outDir, 'admin.html');
					const indexHtml = path.join(outDir, 'index.html');
					if (fs.existsSync(adminHtml)) {
						fs.renameSync(adminHtml, indexHtml);
					}
					const adminPreviewHtml = path.join(outDir, 'admin-preview.html');
					const previewHtml = path.join(outDir, 'preview.html');
					if (fs.existsSync(adminPreviewHtml)) {
						fs.renameSync(adminPreviewHtml, previewHtml);
					}
					for (const file of [
						'favicon.ico',
						'favicon.png',
						'favicon.svg',
						'nautilus-horizontal.svg',
						'nautilus-loader.svg',
					]) {
						const src = path.resolve(import.meta.dirname, 'public', file);
						if (fs.existsSync(src)) {
							fs.copyFileSync(src, path.join(outDir, file));
						}
					}
				},
			},
		],
		define: {
			'import.meta.env.PUBLIC_TURNSTILE_SITE_KEY': JSON.stringify(env.PUBLIC_TURNSTILE_SITE_KEY ?? ''),
		},
		resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
		server: {
			proxy: {
				'/api': 'http://127.0.0.1:8788',
			},
		},
		build: {
			outDir,
			emptyOutDir: true,
			rollupOptions: {
				input: {
					index: path.resolve(import.meta.dirname, './admin.html'),
					preview: path.resolve(import.meta.dirname, './admin-preview.html'),
				},
				output: {
					entryFileNames: 'assets/[name]-[hash].js',
					chunkFileNames: 'assets/[name]-[hash].js',
					assetFileNames: 'assets/[name]-[hash][extname]',
				},
			},
		},
	};
});
