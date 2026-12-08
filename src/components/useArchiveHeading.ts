import { useCallback, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';

export function useArchiveHeading() {
	const { pathname } = useLocation();
	const navigation = useNavigationType();
	const lastHandledPath = useRef<string | null>(null);

	return useCallback(
		(node: HTMLHeadingElement | null) => {
			if (!node || navigation !== 'PUSH' || lastHandledPath.current === pathname) return;
			lastHandledPath.current = pathname;
			node.focus({ preventScroll: true });
			window.scrollTo(0, 0);
		},
		[navigation, pathname],
	);
}
