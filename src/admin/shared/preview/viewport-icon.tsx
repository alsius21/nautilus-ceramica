import React from 'react';
import { Maximize2, Monitor, Smartphone, Tablet } from 'lucide-react';

export function ViewportIcon({
	vp,
	desktopVariant = 'monitor',
}: {
	vp: 'desktop' | 'full' | 'tablet' | 'mobile';
	desktopVariant?: 'monitor' | 'maximize';
}) {
	if (vp === 'mobile') return <Smartphone aria-hidden="true" />;
	if (vp === 'tablet') return <Tablet aria-hidden="true" />;
	if (vp === 'full' || desktopVariant === 'maximize') return <Maximize2 aria-hidden="true" />;
	return <Monitor aria-hidden="true" />;
}
