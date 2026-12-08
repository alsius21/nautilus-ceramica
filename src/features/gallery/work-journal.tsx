import React from 'react';
import { Link } from 'react-router';
import { t, type Locale } from '@/i18n';
import { getSlug, type Work } from '@/lib/content';
import { ArchiveJournal } from '../../components/archive-journal';
import { ShareButton } from '../../components/share-button';
import { localeUrl } from '../../routes';

export function WorkJournal({ locale, work }: { locale: Locale; work: Work }) {
	const title = work.title[locale];
	const description = work.description[locale];
	const madeAt = work.madeAt ? new Date(`${work.madeAt}T12:00:00`) : null;
	const madeAtLabel = madeAt && !Number.isNaN(madeAt.getTime())
		? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(madeAt)
		: null;
	return (
		<ArchiveJournal
			locale={locale}
			section="gallery"
			title={title}
			description={description}
			context={t(locale, `work.made.${work.made}`)}
			images={work.images}
			category={work.category}
			languageTarget={(code) => localeUrl(code, `/${t(code, 'gallery.path')}/${getSlug(work, code)}`)}
		>
			{madeAtLabel && <p className="studio-archive-date">{t(locale, 'work.made_at')} <time dateTime={work.madeAt}>{madeAtLabel}</time></p>}
			<div className="studio-archive-actions">
				<ShareButton title={title} text={description} locale={locale} />
				{work.shop.available && (
					<Link className="studio-archive-link" to={localeUrl(locale, `/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${getSlug(work, locale)}`)}>
						{t(locale, 'shop.view_in_shop')} <span aria-hidden="true">→</span>
					</Link>
				)}
			</div>
		</ArchiveJournal>
	);
}
