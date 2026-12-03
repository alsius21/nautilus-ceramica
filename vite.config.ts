import { defineConfig } from 'vite-plus';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { resolveSiteUrl } from './src/site.ts';
import viteContentEditor from './tools/vite-content-editor.mjs';

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, import.meta.dirname, '');
	return {
		root: import.meta.dirname,
		base: resolveSiteUrl(env.VITE_SITE_URL).pathname,
		publicDir: path.resolve(import.meta.dirname, './public'),
		plugins: [viteContentEditor(), react()],
		define: { 'import.meta.env.PUBLIC_SHOP_ENABLED': JSON.stringify(env.PUBLIC_SHOP_ENABLED ?? '') },
		resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
		build: {
			outDir: path.resolve(import.meta.dirname, './dist'),
			emptyOutDir: true,
			manifest: true,
			rollupOptions: { output: { entryFileNames: 'assets/app.js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } },
		},
	};
});
