import React from 'react';
import { Link } from 'react-router';
import { APP_VERSION, APP_VERSION_DETAIL } from '@/consts';
import { t, type Locale } from '@/i18n';
import { useContent } from '@/lib/content';
import { localeUrl } from '../routes';

export function Footer({ locale, studio = false, children }: { locale: Locale; studio?: boolean; children?: React.ReactNode }) {
	const { studio: studioSettings } = useContent();
	return (
		<footer className="site-footer">
			<span className="footer-version" data-studio={studio || undefined} title={APP_VERSION_DETAIL}>{APP_VERSION}</span>
			<div className="footer-links">
				{children}
				<Link className="footer-legal" to={localeUrl(locale, `/${t(locale, 'about.path')}`)}>{t(locale, 'about.footer')}</Link>
				<Link className="footer-legal" to={localeUrl(locale, `/${t(locale, 'legal.path')}`)}>{t(locale, 'legal.footer')}</Link>
				<Link className="footer-cookies" to={localeUrl(locale, `/${t(locale, 'cookie.path')}`)}>{t(locale, 'cookie.footer')}</Link>
				<a className="footer-instagram" href={studioSettings.instagramUrl} target="_blank" rel="noopener noreferrer">Instagram</a>
			</div>
		</footer>
	);
}
