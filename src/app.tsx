import React from 'react';
import { Navigate, useLocation } from 'react-router';
import { SHOP_DISABLED_BY_ENV } from '@/consts';
import { t } from '@/i18n';
import {
	About,
	CookiePolicy,
	ExhibitionJournal,
	Exhibitions,
	Gallery,
	LegalNotice,
	NotFound,
	Shop,
	ShopContact,
	ShopJournal,
	Welcome,
	WorkJournal,
} from './components';
import { useContent } from '@/lib/content';
import { localeUrl, resolveRoute } from './routes';

export default function App() {
	const { pathname } = useLocation();
	const snapshot = useContent();
	const route = resolveRoute(pathname, snapshot);
	switch (route.kind) {
		case 'home':
			return <Welcome locale={route.locale} />;
		case 'gallery':
			return <Gallery locale={route.locale} />;
		case 'work':
			return <WorkJournal locale={route.locale} work={route.work} />;
		case 'exhibitions':
			return <Exhibitions locale={route.locale} />;
		case 'exhibition':
			return <ExhibitionJournal locale={route.locale} exhibition={route.exhibition} />;
		case 'shop':
			return <Shop locale={route.locale} />;
		case 'shopWork':
			return <ShopJournal locale={route.locale} work={route.work} />;
		case 'order': {
			const shopEnabled = !SHOP_DISABLED_BY_ENV && snapshot.studio.shopEnabled;
			if (typeof window !== 'undefined' && !shopEnabled) {
				return <Navigate to={localeUrl(route.locale, `/${t(route.locale, 'shop.path')}`)} replace />;
			}
			return <ShopContact locale={route.locale} />;
		}
		case 'about':
			return <About locale={route.locale} />;
		case 'legal':
			return <LegalNotice locale={route.locale} />;
		case 'cookies':
			return <CookiePolicy locale={route.locale} />;
		default:
			return <NotFound locale={route.locale} />;
	}
}
