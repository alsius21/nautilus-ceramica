import React from 'react';
import { cn } from './utils';

export function SegmentedControl({
	className,
	children,
	...props
}: React.ComponentProps<'div'>) {
	return (
		<div
			data-slot="segmented-control"
			role="group"
			className={cn(
				'inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-muted/85 p-1',
				className,
			)}
			{...props}
		>
			{children}
		</div>
	);
}

export function SegmentedOption({
	active,
	className,
	type = 'button',
	...props
}: React.ComponentProps<'button'> & { active: boolean }) {
	return (
		<button
			data-slot="segmented-option"
			type={type}
			aria-pressed={active}
			className={cn(
				'inline-flex min-h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-all cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5 [&_svg]:shrink-0',
				active
					? 'bg-card text-foreground shadow-xs ring-1 ring-border/70'
					: 'text-muted-foreground hover:bg-background/55 hover:text-foreground',
				className,
			)}
			{...props}
		/>
	);
}
