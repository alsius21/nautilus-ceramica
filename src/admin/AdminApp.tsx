import React, { useEffect, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { ExhibitionsPanel } from './ExhibitionsPanel';
import { InquiriesPanel } from './InquiriesPanel';
import { PagesPanel } from './PagesPanel';
import { DictionaryProvider } from './SpellcheckField';
import { StudioEditor } from './StudioEditor';
import { WorksPanel } from './WorksPanel';
import { loginFormSchema, type LoginFormValues } from './forms/login-schema';
import { valibotResolver } from './forms/valibot-resolver';
import { createAdminQueryClient } from './queries/client';
import {
	useFailedInquiriesCountQuery,
	useLoginMutation,
	useLogoutMutation,
	useSessionQuery,
} from './queries/cms';

type TabKey = 'works' | 'exhibitions' | 'pages' | 'inquiries';
type WorkspaceMode = 'studio' | 'backoffice';

const THEME_KEY = 'nautilus-admin-theme';

function readInitialTheme(): 'light' | 'dark' {
	try {
		const saved = localStorage.getItem(THEME_KEY);
		if (saved === 'light' || saved === 'dark') return saved;
	} catch { /* ignore */ }
	return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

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
	const [theme, setTheme] = useState<'light' | 'dark'>(readInitialTheme);

	const sessionQuery = useSessionQuery();
	const session = sessionQuery.data ?? null;
	const isAuthenticated = Boolean(session?.configured && session.authenticated);
	const failedEmailsQuery = useFailedInquiriesCountQuery(isAuthenticated);
	const failedEmails = failedEmailsQuery.data ?? 0;
	const logoutMutation = useLogoutMutation();

	useEffect(() => {
		document.documentElement.dataset.theme = theme;
		try {
			localStorage.setItem(THEME_KEY, theme);
		} catch { /* ignore */ }
	}, [theme]);

	if (sessionQuery.isLoading) {
		return (
			<main className="admin-login-wrap">
				<div className="admin-card admin-login-card">
					<h1 className="admin-title">nautilusceramica</h1>
					<p className="admin-subtitle">Comprovant sessió d’administració…</p>
				</div>
			</main>
		);
	}

	if (sessionQuery.error) {
		const loadError =
			sessionQuery.error instanceof Error
				? sessionQuery.error.message
				: 'No s’ha pogut verificar la sessió.';
		return (
			<main className="admin-login-wrap">
				<div className="admin-card admin-login-card">
					<h1 className="admin-title">Error de connexió</h1>
					<p className="status-banner" data-tone="error" role="alert">{loadError}</p>
					<button type="button" className="btn btn-primary" onClick={() => void sessionQuery.refetch()}>
						Reintentar
					</button>
				</div>
			</main>
		);
	}

	if (!session || !session.configured) {
		return (
			<main className="admin-login-wrap">
				<div className="admin-card admin-login-card">
					<span className="admin-badge">Estudi Admin · Fail-closed</span>
					<h1 className="admin-title">Autenticació pendent de configurar</h1>
					<p className="admin-subtitle">
						Per protegir el taller, el Worker bloqueja l’accés fins que es defineixi Cloudflare Access o <code>ADMIN_PASSWORD_HASH</code>. Consulta <code>docs/cms-adr.md</code>.
					</p>
				</div>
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
					onToggleTheme={() => setTheme((curr) => (curr === 'dark' ? 'light' : 'dark'))}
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
		<div className="admin-shell">
			<header className="admin-header">
				<div className="admin-header-inner">
					<div className="admin-brand-group">
						<span className="admin-brand">nautilusceramica</span>
						<span className="admin-badge">Taller Admin</span>
					</div>

					<nav className="admin-nav" role="tablist" aria-label="Seccions d’administració">
						{(
							[
								['works', 'Obra i Botiga'],
								['exhibitions', 'Exposicions'],
								['pages', 'Textos i Estudi'],
								['inquiries', 'Sol·licituds'],
							] as const
						).map(([key, label]) => (
							<button
								key={key}
								type="button"
								role="tab"
								className="admin-tab"
								aria-selected={tab === key}
								onClick={() => setTab(key)}
							>
								{label}
								{key === 'inquiries' && failedEmails > 0 && (
									<span className="admin-count-pill" title="Correus pendents de reintent">{failedEmails}</span>
								)}
							</button>
						))}
					</nav>

					<div className="admin-actions-bar">
						<button
							type="button"
							className="btn"
							onClick={() => setWorkspace('studio')}
						>
							← Editor visual
						</button>
						<button
							type="button"
							className="btn btn-quiet"
							onClick={() => setTheme((curr) => (curr === 'dark' ? 'light' : 'dark'))}
						>
							{theme === 'dark' ? 'Clar' : 'Fosc'}
						</button>
						<a className="btn" href={session.publicSiteOrigin} target="_blank" rel="noopener noreferrer">
							Web públic ↗
						</a>
						{session.method === 'session' && (
							<button
								type="button"
								className="btn"
								disabled={logoutMutation.isPending}
								onClick={() => void logoutMutation.mutateAsync()}
							>
								Tancar sessió
							</button>
						)}
					</div>
				</div>
			</header>

			<main className="admin-main">
				<DictionaryProvider>
					{tab === 'works' && <WorksPanel />}
					{tab === 'exhibitions' && <ExhibitionsPanel />}
					{tab === 'pages' && <PagesPanel />}
					{tab === 'inquiries' && <InquiriesPanel />}
				</DictionaryProvider>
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
		<main className="admin-login-wrap">
			<form className="admin-card admin-login-card" onSubmit={submit}>
				<span className="admin-badge">Accés privat · No indexat</span>
				<div>
					<h1 className="admin-title">nautilusceramica</h1>
					<p className="admin-subtitle">Inicia sessió per gestionar peces, textos editorials i sol·licituds.</p>
				</div>

				{methods.passwordAuth ? (
					<div className="stack-md">
						<label className="field">
							<span className="field-label">Correu</span>
							<input
								type="email"
								autoComplete="email"
								required
								{...register('email')}
							/>
							{errors.email?.message && (
								<span className="field-error" role="alert">{errors.email.message}</span>
							)}
						</label>
						<label className="field">
							<span className="field-label">Contrasenya</span>
							<input
								type="password"
								autoComplete="current-password"
								required
								{...register('password')}
							/>
							{errors.password?.message && (
								<span className="field-error" role="alert">{errors.password.message}</span>
							)}
						</label>
						{serverError && <p className="status-banner" data-tone="error" role="alert">{serverError}</p>}
						<button type="submit" className="btn btn-primary" disabled={loginMutation.isPending}>
							{loginMutation.isPending ? 'Entrant…' : 'Entrar al taller'}
						</button>
					</div>
				) : (
					<p className="status-banner" data-tone="warn">
						Aquest domini està protegit exclusivament per Cloudflare Access.
					</p>
				)}
			</form>
		</main>
	);
}
