import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';

export function useArchiveHeading() {
	const heading = useRef<HTMLHeadingElement>(null);
	const { pathname } = useLocation();
	const navigation = useNavigationType();

	useEffect(() => {
		if (navigation !== 'PUSH') return;
		heading.current?.focus({ preventScroll: true });
		window.scrollTo(0, 0);
	}, [navigation, pathname]);

	return heading;
}
