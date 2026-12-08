import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { ContentProvider, defaultSnapshot, type SiteSnapshot } from '@/lib/content';
import App from './app';

export function render(url: string, snapshot: SiteSnapshot = defaultSnapshot) {
	return renderToString(
		<ContentProvider snapshot={snapshot}>
			<MemoryRouter initialEntries={[url]}>
				<App />
			</MemoryRouter>
		</ContentProvider>,
	);
}
