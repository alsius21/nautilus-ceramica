import React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from './utils';

export function NativeSelect({
	className,
	containerClassName,
	size = 'default',
	children,
	...props
}: Omit<React.ComponentProps<'select'>, 'size'> & {
	containerClassName?: string;
	size?: 'default' | 'sm';
}) {
	return (
		<div className={cn('relative inline-flex w-full items-center', containerClassName)}>
			<select
				data-slot="native-select"
				className={cn(
					'w-full appearance-none rounded-lg border border-input bg-background pr-8 pl-3 text-sm text-foreground shadow-2xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50',
					size === 'sm' ? 'h-8 text-xs pl-2.5 pr-7' : 'h-10',
					className,
				)}
				{...props}
			>
				{children}
			</select>
			<ChevronDown
				className="pointer-events-none absolute right-2.5 size-4 text-muted-foreground"
				aria-hidden="true"
			/>
		</div>
	);
}
