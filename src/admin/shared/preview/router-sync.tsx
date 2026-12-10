import React from 'react';
import { Navigate, useLocation } from 'react-router';

export function RouterSync({ pathname }: { pathname: string }) {
	const location = useLocation();
	if (location.pathname !== pathname) {
		return <Navigate to={pathname} replace />;
	}
	return null;
}
