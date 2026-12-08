import React from 'react';
import { cn } from './utils';

export function Checkbox({ className, ...props }: Omit<React.ComponentProps<'input'>, 'type'>) {
	return (
		<input
			data-slot="checkbox"
			type="checkbox"
			className={cn(
				'size-4.5 shrink-0 cursor-pointer rounded border border-input accent-accent transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50',
				className,
			)}
			{...props}
		/>
	);
}

export function CheckboxRow({
	className,
	children,
	...props
}: React.ComponentProps<'label'>) {
	return (
		<label
			className={cn(
				'flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg border border-border/70 bg-background/60 px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted/60',
				className,
			)}
			{...props}
		>
			{children}
		</label>
	);
}
