import React from 'react';
import { Link } from 'react-router';
import { t, type Locale } from '@/i18n';
import { getLegal, useContent } from '@/lib/content';
import { Footer } from '../../components/footer';
import { StudioHeader } from '../../components/studio-header';
import { useArchiveHeading } from '../../components/use-archive-heading';
import { localeUrl } from '../../routes';

export function LegalNotice({ locale }: { locale: Locale }) {
	const snapshot = useContent();
	const legal = getLegal(locale, snapshot);
	const heading = useArchiveHeading();
	const cookiesHref = localeUrl(locale, `/${t(locale, 'cookie.path')}`);
	return (
		<main className="studio-page studio-editorial studio-legal">
			<StudioHeader locale={locale} languageTarget={(code) => localeUrl(code, `/${t(code, 'legal.path')}`)} />
			<div className="studio-back">
				<Link to={localeUrl(locale, '/')}><span aria-hidden="true">←</span> {t(locale, 'legal.back')}</Link>
			</div>
			<article className="studio-editorial-content">
				<header className="studio-archive-intro studio-editorial-intro">
					<p className="studio-kicker">{legal.eyebrow}</p>
					<h1 ref={heading} tabIndex={-1}>{legal.title}</h1>
					<p>{legal.lead}</p>
				</header>
				<div className="studio-clauses">
					{[legal.s2, legal.s3].map((section, index) => (
						<section className="studio-clause" key={index}>
							<h2>{section.title}</h2>
							<p>{section.body}</p>
						</section>
					))}
					<section className="studio-clause">
						<h2>{legal.s4.title}</h2>
						<p>
							<span>{legal.s4.body}</span>{' '}
							<Link className="studio-inline-link" to={cookiesHref}>{legal.s4.linkLabel}</Link>.
						</p>
					</section>
					{[legal.s5, legal.s6].map((section, index) => (
						<section className="studio-clause" key={index}>
							<h2>{section.title}</h2>
							<p>{section.body}</p>
						</section>
					))}
					<p className="studio-updated">{t(locale, 'legal.updated')} — <span>{legal.updated}</span></p>
				</div>
			</article>
			<Footer locale={locale} studio />
		</main>
	);
}
