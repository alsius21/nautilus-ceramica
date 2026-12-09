import React from 'react';
import { ChevronDown, ChevronUp, Image as ImageIcon } from 'lucide-react';
import { t, type Locale } from '@/i18n';
import { getSlug, type WorkContent } from '@/lib/content';
import { localeUrl, type Route } from '@/routes';
import { applyTemplateToWork, WORK_TEMPLATES, type WorkTemplateId } from '../../studio-templates';
import { Button } from '../../ui/button';
import { Card } from '../../ui/card';
import { SegmentedControl, SegmentedOption } from '../../ui/segmented-control';
import { cn } from '../../ui/utils';

export function StudioTemplateRibbon({
	activeWork,
	activeTemplate,
	activePhotosCount,
	activeRoute,
	locale,
	collapsed,
	onToggleCollapsed,
	onChangeTemplate,
	onPatchWork,
	onOpenPhotos,
	onNavigatePath,
}: {
	activeWork: WorkContent;
	activeTemplate: WorkTemplateId;
	activePhotosCount: number;
	activeRoute: Route;
	locale: Locale;
	collapsed: boolean;
	onToggleCollapsed: () => void;
	onChangeTemplate: (template: WorkTemplateId) => void;
	onPatchWork: (updater: (curr: WorkContent) => WorkContent) => void;
	onOpenPhotos: () => void;
	onNavigatePath: (path: string) => void;
}) {
	return (
		<Card
			className="pointer-events-auto w-full max-w-4xl border-border bg-card/95 p-3.5 shadow-xl backdrop-blur-md space-y-3"
			role="region"
			aria-label="Plantilla de peça"
		>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<strong className="font-display text-lg font-normal text-foreground">Plantilla de peça</strong>
				<div className="flex flex-wrap items-center gap-2">
					{activeTemplate === 'wide-square' && (
						<SegmentedControl>
							<SegmentedOption
								active={activeWork.category === 'bowl'}
								onClick={() => onPatchWork((w) => ({ ...w, category: 'bowl' }))}
							>
								Quadrada 1:1 (bol)
							</SegmentedOption>
							<SegmentedOption
								active={activeWork.category === 'sculpture'}
								onClick={() => onPatchWork((w) => ({ ...w, category: 'sculpture' }))}
							>
								Panoràmica (escultura)
							</SegmentedOption>
						</SegmentedControl>
					)}
					<Button variant="outline" size="sm" onClick={onOpenPhotos}>
						<ImageIcon className="size-3.5" aria-hidden="true" />
						Fotografies ({activePhotosCount})
					</Button>
					<Button variant="ghost" size="sm" aria-expanded={!collapsed} onClick={onToggleCollapsed}>
						{collapsed ? <ChevronUp className="size-3.5" aria-hidden="true" /> : <ChevronDown className="size-3.5" aria-hidden="true" />}
						{collapsed ? 'Mostrar plantilles' : 'Amagar plantilles'}
					</Button>
				</div>
			</div>

			{!collapsed && (
				<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
					{WORK_TEMPLATES.map((tmpl) => {
						const active = activeTemplate === tmpl.id;
						return (
							<button
								key={tmpl.id}
								type="button"
								aria-pressed={active}
								onClick={() => {
									onChangeTemplate(tmpl.id);
									onPatchWork((w) => applyTemplateToWork(w, tmpl.id));
									if (tmpl.id === 'shop') {
										onNavigatePath(
											localeUrl(
												locale,
												`/${t(locale, 'shop.path')}/${t(locale, 'shop.article.path')}/${getSlug(activeWork, locale)}`,
											),
										);
									} else if (activeRoute.kind === 'shopWork') {
										onNavigatePath(
											localeUrl(locale, `/${t(locale, 'gallery.path')}/${getSlug(activeWork, locale)}`),
										);
									}
								}}
								className={cn(
									'grid gap-1 rounded-xl border p-3 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
									active
										? 'border-accent bg-status-ok-bg text-status-ok-ink ring-1 ring-accent/40'
										: 'border-border bg-background hover:border-foreground/40',
								)}
							>
								<span className="text-sm font-semibold">{tmpl.label}</span>
								<small className={cn('text-xs leading-snug', active ? 'text-status-ok-ink/85' : 'text-muted-foreground')}>
									{tmpl.summary}
								</small>
							</button>
						);
					})}
				</div>
			)}
		</Card>
	);
}
