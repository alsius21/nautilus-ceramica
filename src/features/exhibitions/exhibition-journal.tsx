import React from 'react';
import { t, type Locale } from '@/i18n';
import type { Exhibition } from '@/lib/content';
import { ArchiveJournal } from '../../components/archive-journal';
import { localeUrl } from '../../routes';

export function ExhibitionJournal({ locale, exhibition }: { locale: Locale; exhibition: Exhibition }) {
	return (
		<ArchiveJournal
			locale={locale}
			section="exhibitions"
			title={exhibition.title[locale]}
			description={exhibition.description[locale]}
			context={exhibition.venue[locale]}
			images={exhibition.images}
			languageTarget={(code) => localeUrl(code, `/${t(code, 'exhibitions.path')}/${exhibition.slug}`)}
		>
			{exhibition.url && (
				<a className="studio-archive-link" href={exhibition.url} target="_blank" rel="noopener noreferrer">
					{t(locale, 'exhibit.visit')} <span aria-hidden="true">↗</span>
				</a>
			)}
		</ArchiveJournal>
	);
}
