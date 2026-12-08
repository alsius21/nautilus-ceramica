import React from 'react';
import { cn } from './utils';

export function Card({ className, ...props }: React.ComponentProps<'div'>) {
	return (
		<div
			data-slot="card"
			className={cn(
				'rounded-xl border border-border bg-card text-card-foreground shadow-2xs',
				className,
			)}
			{...props}
		/>
	);
}

export function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
	return (
		<div
			data-slot="card-header"
			className={cn('flex flex-wrap items-start justify-between gap-2 px-5 pt-5 pb-3', className)}
			{...props}
		/>
	);
}

export function CardTitle({ className, ...props }: React.ComponentProps<'h2'>) {
	return (
		<h2
			data-slot="card-title"
			className={cn('font-display text-xl font-normal tracking-tight text-foreground m-0', className)}
			{...props}
		/>
	);
}

export function CardDescription({ className, ...props }: React.ComponentProps<'p'>) {
	return (
		<p
			data-slot="card-description"
			className={cn('text-sm text-muted-foreground leading-relaxed m-0', className)}
			{...props}
		/>
	);
}

export function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
	return (
		<div data-slot="card-content" className={cn('px-5 pb-5', className)} {...props} />
	);
}

export function CardFooter({ className, ...props }: React.ComponentProps<'div'>) {
	return (
		<div
			data-slot="card-footer"
			className={cn('flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3.5', className)}
			{...props}
		/>
	);
}
