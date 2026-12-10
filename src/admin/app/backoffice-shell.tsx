import React from 'react';
import {
	ArrowLeft,
	CalendarRange,
	ExternalLink,
	FileText,
	Inbox,
	Layers,
	LogOut,
	Moon,
	Sun,
} from 'lucide-react';
import { ExhibitionsPanel } from '../features/exhibitions/exhibitions-panel';
import { InquiriesPanel } from '../features/inquiries/inquiries-panel';
import { PagesPanel } from '../features/pages/pages-panel';
import { WorksPanel } from '../features/works/works-panel';
import type { BackofficeTab } from '../lib/constants';
import { Badge } from '../ui/badge';
import { Button, buttonVariants } from '../ui/button';
import { Separator } from '../ui/separator';
import { cn } from '../ui/utils';
import type { AdminTheme } from './admin-theme';

const NAV_ITEMS = [
	{ key: 'works', label: 'Obra i Botiga', Icon: Layers },
	{ key: 'exhibitions', label: 'Exposicions', Icon: CalendarRange },
	{ key: 'pages', label: 'Textos i Estudi', Icon: FileText },
	{ key: 'inquiries', label: 'Sol·licituds', Icon: Inbox },
] as const;

export function BackofficeShell({
	tab,
	onSelectTab,
	onOpenStudio,
	theme,
	onToggleTheme,
	publicSiteOrigin,
	failedEmails,
	canLogout,
	logoutPending,
	onLogout,
}: {
	tab: BackofficeTab;
	onSelectTab: (tab: BackofficeTab) => void;
	onOpenStudio: () => void;
	theme: AdminTheme;
	onToggleTheme: () => void;
	publicSiteOrigin: string;
	failedEmails: number;
	canLogout: boolean;
	logoutPending: boolean;
	onLogout: () => void;
}) {
	return (
		<div className="min-h-dvh flex flex-col lg:flex-row bg-background text-foreground">
			<aside className="shrink-0 bg-sidebar border-b border-sidebar-border lg:w-64 lg:border-b-0 lg:border-r lg:sticky lg:top-0 lg:h-dvh lg:flex lg:flex-col">
				<div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 lg:flex-col lg:items-stretch lg:gap-4 lg:p-5">
					<div className="flex items-center justify-between gap-2">
						<div className="flex items-center gap-2.5">
							<span className="font-display text-xl tracking-tight text-foreground">nautilusceramica</span>
							<Badge variant="outline" className="text-[10px] uppercase tracking-wider px-2 py-0.5">
								Taller
							</Badge>
						</div>
					</div>

					<Button
						variant="secondary"
						className="bg-card hover:bg-card/80 border-border shadow-2xs lg:w-full lg:justify-start"
						onClick={onOpenStudio}
					>
						<ArrowLeft className="size-4" aria-hidden="true" />
						<span className="sr-only">← </span>
						<span>Editor visual</span>
					</Button>
				</div>

				<Separator className="hidden lg:block" />

				<nav
					className="flex flex-wrap gap-1 px-4 pb-3 lg:flex-1 lg:flex-col lg:flex-nowrap lg:gap-1 lg:p-3 lg:overflow-y-auto"
					role="tablist"
					aria-label="Seccions d’administració"
				>
					{NAV_ITEMS.map(({ key, label, Icon }) => {
						const active = tab === key;
						return (
							<button
								key={key}
								type="button"
								role="tab"
								aria-selected={active}
								onClick={() => onSelectTab(key)}
								className={cn(
									'inline-flex min-h-10 items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:w-full',
									active
										? 'bg-primary text-primary-foreground shadow-xs'
										: 'text-muted-foreground hover:bg-sidebar-accent hover:text-foreground',
								)}
							>
								<span className="inline-flex items-center gap-2.5 truncate">
									<Icon className="size-4 shrink-0" aria-hidden="true" />
									<span className="truncate">{label}</span>
								</span>
								{key === 'inquiries' && failedEmails > 0 && (
									<Badge variant="failed" title="Correus pendents de reintent" className="px-1.5 py-0 text-[11px] tabular-nums">
										{failedEmails}
									</Badge>
								)}
							</button>
						);
					})}
				</nav>

				<div className="flex flex-wrap items-center gap-2 border-t border-sidebar-border px-4 py-2.5 lg:flex-col lg:items-stretch lg:gap-1.5 lg:p-3">
					<div className="flex items-center gap-1.5 lg:grid lg:grid-cols-2">
						<Button variant="ghost" size="sm" className="justify-start" onClick={onToggleTheme}>
							{theme === 'dark' ? <Sun className="size-3.5" aria-hidden="true" /> : <Moon className="size-3.5" aria-hidden="true" />}
							<span>{theme === 'dark' ? 'Clar' : 'Fosc'}</span>
						</Button>
						<a
							href={publicSiteOrigin}
							target="_blank"
							rel="noopener noreferrer"
							className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'justify-start text-muted-foreground hover:text-foreground')}
						>
							<ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
							<span>Web públic</span>
							<span className="sr-only"> ↗</span>
						</a>
					</div>
					{canLogout && (
						<Button
							variant="ghost"
							size="sm"
							className="justify-start text-muted-foreground hover:text-foreground"
							disabled={logoutPending}
							onClick={onLogout}
						>
							<LogOut className="size-3.5" aria-hidden="true" />
							<span>Tancar sessió</span>
						</Button>
					)}
				</div>
			</aside>

			<main className="min-w-0 flex-1">
				<div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 has-[.workspace-split]:max-w-[96rem]">
					{tab === 'works' && <WorksPanel />}
					{tab === 'exhibitions' && <ExhibitionsPanel />}
					{tab === 'pages' && <PagesPanel />}
					{tab === 'inquiries' && <InquiriesPanel />}
				</div>
			</main>
		</div>
	);
}
