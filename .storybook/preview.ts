import React, { useEffect } from 'react';
import type { Preview } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { ContentProvider } from '../src/lib/content';
import '../src/base.css';
import '../src/studio.css';

const preview: Preview = {
	parameters: {
		layout: 'fullscreen',
	},
	decorators: [
		(Story, context) => {
			const theme = context.parameters.theme === 'dark' ? 'dark' : 'light';
			const locale = (context.parameters.locale as string | undefined) ?? 'ca';
			const initialPath = (context.parameters.initialPath as string | undefined) ?? '/';
			const cartIds = context.parameters.cartIds as string[] | undefined;

			if (typeof window !== 'undefined') {
				try {
					if (cartIds) {
						window.localStorage.setItem('nautilus-cart', JSON.stringify(cartIds));
					} else {
						window.localStorage.removeItem('nautilus-cart');
					}
				} catch { /* ignore storage restrictions */ }
			}

			useEffect(() => {
				document.documentElement.dataset.theme = theme;
				document.documentElement.lang = locale;
			}, [theme, locale]);

			if (typeof document !== 'undefined') {
				document.documentElement.dataset.theme = theme;
				document.documentElement.lang = locale;
			}

			return React.createElement(
				ContentProvider,
				{
					snapshot: context.parameters.snapshot,
					resolveImageUrl: context.parameters.resolveImageUrl,
				},
				React.createElement(
					MemoryRouter,
					{ initialEntries: [initialPath] },
					React.createElement(Story),
				),
			);
		},
	],
};

export default preview;
