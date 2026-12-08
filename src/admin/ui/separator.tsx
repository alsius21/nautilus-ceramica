import React from 'react';
import { cn } from './utils';

export function Separator({
	orientation = 'horizontal',
	className,
	...props
}: React.ComponentProps<'div'> & { orientation?: 'horizontal' | 'vertical' }) {
	return (
		<div
			data-slot="separator"
			role="separator"
			aria-orientation={orientation}
			className={cn(
				'shrink-0 bg-border',
				orientation === 'horizontal' ? 'h-px w-full' : 'h-5 w-px',
				className,
			)}
			{...props}
		/>
	);
}
