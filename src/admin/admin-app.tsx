import React, { useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import {
	ArrowLeft,
	CalendarRange,
	ExternalLink,
	FileText,
	Inbox,
	Layers,
	Lock,
	LogOut,
	Moon,
	RefreshCw,
	Sun,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { setAdminTheme, toggleAdminTheme, useAdminTheme } from './admin-theme';
import { ExhibitionsPanel } from './exhibitions-panel';
import { InquiriesPanel } from './inquiries-panel';
import { PagesPanel } from './pages-panel';
import { DictionaryProvider } from './spellcheck-field';
import { StudioEditor } from './studio-editor';
import { WorksPanel } from './works-panel';
import { loginFormSchema, type LoginFormValues } from './forms/login-schema';
import { valibotResolver } from './forms/valibot-resolver';
import { createAdminQueryClient } from './queries/client';
import {
	useFailedInquiriesCountQuery,
	useLoginMutation,
	useLogoutMutation,
	useSessionQuery,
} from './queries/cms';
import { Alert } from './ui/alert';
import { Badge } from './ui/badge';
import { Button, buttonVariants } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Separator } from './ui/separator';
import { Skeleton } from './ui/skeleton';
import { cn } from './ui/utils';

type TabKey = 'works' | 'exhibitions' | 'pages' | 'inquiries';
type WorkspaceMode = 'studio' | 'backoffice';

const NAV_ITEMS = [
	{ key: 'works', label: 'Obra i Botiga', Icon: Layers },
	{ key: 'exhibitions', label: 'Exposicions', Icon: CalendarRange },
	{ key: 'pages', label: 'Textos i Estudi', Icon: FileText },
	{ key: 'inquiries', label: 'Sol·licituds', Icon: Inbox },
] as const;

export function AdminApp() {
	const [queryClient] = useState(createAdminQueryClient);
	return (
		<QueryClientProvider client={queryClient}>
			<AdminAppInner />
		</QueryClientProvider>
	);
}

function AdminAppInner() {
	const [tab, setTab] = useState<TabKey>('works');
	const [workspace, setWorkspace] = useState<WorkspaceMode>('studio');
	const theme = useAdminTheme();

	const sessionQuery = useSessionQuery();
	const session = sessionQuery.data ?? null;
	const isAuthenticated = Boolean(session?.configured && session.authenticated);
	const failedEmailsQuery = useFailedInquiriesCountQuery(isAuthenticated);
	const failedEmails = failedEmailsQuery.data ?? 0;
	const logoutMutation = useLogoutMutation();

	if (sessionQuery.isLoading) {
		return (
			<main className="min-h-dvh grid place-items-center bg-background p-6">
				<Card className="w-full max-w-md shadow-sm">
					<CardHeader className="block space-y-2">
						<CardTitle className="text-3xl">nautilusceramica</CardTitle>
						<CardDescription>Comprovant sessió d’administració…</CardDescription>
					</CardHeader>
					<CardContent className="space-y-3">
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-9 w-36" />
					</CardContent>
				</Card>
			</main>
		);
	}

	if (sessionQuery.error) {
		const loadError =
			sessionQuery.error instanceof Error
				? sessionQuery.error.message
				: 'No s’ha pogut verificar la sessió.';
		return (
			<main className="min-h-dvh grid place-items-center bg-background p-6">
				<Card className="w-full max-w-md shadow-sm">
					<CardHeader className="block space-y-2">
						<CardTitle className="text-2xl">Error de connexió</CardTitle>
					</CardHeader>
					<CardContent className="space-y-4">
						<Alert tone="error">{loadError}</Alert>
						<Button variant="default" onClick={() => void sessionQuery.refetch()}>
							<RefreshCw aria-hidden="true" />
							Reintentar
						</Button>
					</CardContent>
				</Card>
			</main>
		);
	}

	if (!session || !session.configured) {
		return (
			<main className="min-h-dvh grid place-items-center bg-background p-6">
				<Card className="w-full max-w-md shadow-sm">
					<CardHeader className="block space-y-2">
						<Badge variant="outline" className="uppercase tracking-wider text-[10px]">
							<Lock className="size-3" aria-hidden="true" />
							Estudi Admin · Fail-closed
						</Badge>
						<CardTitle className="text-2xl">Autenticació pendent de configurar</CardTitle>
						<CardDescription>
							Per protegir el taller, el Worker bloqueja l’accés fins que es defineixi Cloudflare Access o{' '}
							<code className="rounded bg-muted px-1 py-0.5 text-xs">ADMIN_PASSWORD_HASH</code>. Consulta{' '}
							<code className="rounded bg-muted px-1 py-0.5 text-xs">docs/cms-adr.md</code>.
						</CardDescription>
					</CardHeader>
				</Card>
			</main>
		);
	}

	if (!session.authenticated) {
		return <LoginView methods={session.methods} />;
	}

	if (workspace === 'studio') {
		return (
			<DictionaryProvider>
				<StudioEditor
					theme={theme}
					onToggleTheme={toggleAdminTheme}
					onSetTheme={setAdminTheme}
					publicSiteOrigin={session.publicSiteOrigin}
					failedEmails={failedEmails}
					canLogout={session.method === 'session'}
					onOpenBackoffice={(initialTab) => {
						if (initialTab) setTab(initialTab);
						setWorkspace('backoffice');
					}}
					onLogout={async () => {
						await logoutMutation.mutateAsync();
					}}
				/>
			</DictionaryProvider>
		);
	}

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
						onClick={() => setWorkspace('studio')}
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
								onClick={() => setTab(key)}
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
						<Button variant="ghost" size="sm" className="justify-start" onClick={toggleAdminTheme}>
							{theme === 'dark' ? <Sun className="size-3.5" aria-hidden="true" /> : <Moon className="size-3.5" aria-hidden="true" />}
							<span>{theme === 'dark' ? 'Clar' : 'Fosc'}</span>
						</Button>
						<a
							href={session.publicSiteOrigin}
							target="_blank"
							rel="noopener noreferrer"
							className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'justify-start text-muted-foreground hover:text-foreground')}
						>
							<ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
							<span>Web públic</span>
							<span className="sr-only"> ↗</span>
						</a>
					</div>
					{session.method === 'session' && (
						<Button
							variant="ghost"
							size="sm"
							className="justify-start text-muted-foreground hover:text-foreground"
							disabled={logoutMutation.isPending}
							onClick={() => void logoutMutation.mutateAsync()}
						>
							<LogOut className="size-3.5" aria-hidden="true" />
							<span>Tancar sessió</span>
						</Button>
					)}
				</div>
			</aside>

			<main className="min-w-0 flex-1">
				<div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 has-[.workspace-split]:max-w-[96rem]">
					<DictionaryProvider>
						{tab === 'works' && <WorksPanel />}
						{tab === 'exhibitions' && <ExhibitionsPanel />}
						{tab === 'pages' && <PagesPanel />}
						{tab === 'inquiries' && <InquiriesPanel />}
					</DictionaryProvider>
				</div>
			</main>
		</div>
	);
}

function LoginView({
	methods,
}: {
	methods: { cfAccess: boolean; passwordAuth: boolean };
}) {
	const loginMutation = useLoginMutation();
	const {
		register,
		handleSubmit,
		formState: { errors },
	} = useForm<LoginFormValues>({
		resolver: valibotResolver(loginFormSchema),
		defaultValues: { email: '', password: '' },
	});

	const submit = handleSubmit(async (values) => {
		await loginMutation.mutateAsync({
			email: values.email.trim(),
			password: values.password,
		});
	});

	const serverError =
		loginMutation.error instanceof Error
			? loginMutation.error.message
			: loginMutation.isError
				? 'Credencials incorrectes.'
				: '';

	return (
		<main className="min-h-dvh grid place-items-center bg-background p-6">
			<Card className="w-full max-w-md shadow-sm">
				<CardHeader className="block space-y-2">
					<Badge variant="outline" className="uppercase tracking-wider text-[10px]">
						Accés privat · No indexat
					</Badge>
					<CardTitle className="text-3xl">nautilusceramica</CardTitle>
					<CardDescription>Inicia sessió per gestionar peces, textos editorials i sol·licituds.</CardDescription>
				</CardHeader>
				<CardContent>
					{methods.passwordAuth ? (
						<form className="space-y-4" onSubmit={submit}>
							<div className="space-y-1.5">
								<Label htmlFor="login-email">Correu</Label>
								<Input
									id="login-email"
									type="email"
									autoComplete="email"
									required
									{...register('email')}
								/>
								{errors.email?.message && (
									<p className="text-xs text-status-error-ink m-0" role="alert">{errors.email.message}</p>
								)}
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="login-password">Contrasenya</Label>
								<Input
									id="login-password"
									type="password"
									autoComplete="current-password"
									required
									{...register('password')}
								/>
								{errors.password?.message && (
									<p className="text-xs text-status-error-ink m-0" role="alert">{errors.password.message}</p>
								)}
							</div>
							{serverError && <Alert tone="error">{serverError}</Alert>}
							<Button type="submit" variant="default" className="w-full" disabled={loginMutation.isPending}>
								{loginMutation.isPending ? 'Entrant…' : 'Entrar al taller'}
							</Button>
						</form>
					) : (
						<Alert tone="warn">Aquest domini està protegit exclusivament per Cloudflare Access.</Alert>
					)}
				</CardContent>
			</Card>
		</main>
	);
}
