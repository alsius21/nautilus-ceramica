import React, { useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { BRAND_NAME } from '@/consts';
import { locales, t, type Locale } from '@/i18n';
import { useContent } from '@/lib/content';
import { BASE, localeUrl } from '../routes';
import { ThemeControl } from '../theme-control';

export function StudioHeader({ locale, languageTarget, selection, section, detail = false, defaultOpen = false }: {
	locale: Locale;
	languageTarget: (code: Locale) => string;
	selection?: React.ReactNode;
	section?: 'gallery' | 'exhibitions' | 'shop' | 'about';
	detail?: boolean;
	defaultOpen?: boolean;
}) {
	const { studio } = useContent();
	const { pathname } = useLocation();
	const [menuOverride, setMenuOverride] = useState<{ pathname: string; open: boolean } | null>(null);
	const menuOpen = menuOverride && menuOverride.pathname === pathname ? menuOverride.open : defaultOpen;
	const menuButton = useRef<HTMLButtonElement>(null);
	const languageMenu = useRef<HTMLDetailsElement>(null);
	const menuId = useId();
	const current = detail ? 'location' : 'page';

	return (
		<header
			className="studio-header"
			onKeyDown={(event) => {
				if (event.key !== 'Escape' || event.defaultPrevented) return;
				if (languageMenu.current?.open) {
					languageMenu.current.open = false;
					languageMenu.current.querySelector('summary')?.focus();
				} else if (menuOpen) {
					setMenuOverride({ pathname, open: false });
					menuButton.current?.focus();
				}
			}}
		>
			<Link className="studio-brand" to={localeUrl(locale, '/')}>
				<img src={`${BASE}/nautilus-horizontal.svg`} alt={studio.brandName || BRAND_NAME} width="226" height="30" />
			</Link>
			<button
				className="studio-menu"
				type="button"
				ref={menuButton}
				aria-expanded={menuOpen}
				aria-controls={menuId}
				onClick={() => setMenuOverride({ pathname, open: !menuOpen })}
			>
				{t(locale, 'studio.menu')}
			</button>
			<nav className="studio-nav" id={menuId} aria-label={t(locale, 'nav.label')}>
				<Link to={localeUrl(locale, `/${t(locale, 'gallery.path')}`)} aria-current={section === 'gallery' ? current : undefined}>{t(locale, 'studio.work')}</Link>
				<Link to={localeUrl(locale, `/${t(locale, 'exhibitions.path')}`)} aria-current={section === 'exhibitions' ? current : undefined}>{t(locale, 'nav.exhibitions')}</Link>
				<Link to={localeUrl(locale, `/${t(locale, 'shop.path')}`)} aria-current={section === 'shop' ? current : undefined}>{t(locale, 'nav.shop')}</Link>
				<Link to={localeUrl(locale, `/${t(locale, 'about.path')}`)} aria-current={section === 'about' ? current : undefined}>{t(locale, 'studio.about')}</Link>
				{selection}
				<details className="studio-languages" key={pathname} ref={languageMenu}>
					<summary aria-label={`${t(locale, 'lang.selector')} · ${t(locale, 'lang.name')}`}>{locale.toUpperCase()}</summary>
					<div>
						{locales.map((code) => (
							<Link
								key={code}
								to={languageTarget(code)}
								lang={code}
								aria-current={code === locale ? 'page' : undefined}
								onClick={() => languageMenu.current?.removeAttribute('open')}
							>
								{t(code, 'lang.name')}
							</Link>
						))}
					</div>
				</details>
			</nav>
			<ThemeControl locale={locale} />
		</header>
	);
}
