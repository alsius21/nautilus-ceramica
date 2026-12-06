import React, { useEffect, useState } from 'react';
import { getSession, listInquiries, login, logout, type AdminSessionState } from './api';
import { ExhibitionsPanel } from './ExhibitionsPanel';
import { InquiriesPanel } from './InquiriesPanel';
import { PagesPanel } from './PagesPanel';
import { DictionaryProvider } from './SpellcheckField';
import { StudioEditor } from './StudioEditor';
import { WorksPanel } from './WorksPanel';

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
	const [session, setSession] = useState<AdminSessionState | null>(null);
	const [loading, setLoading] = useState(true);
	const [loadError, setLoadError] = useState('');
	const [tab, setTab] = useState<TabKey>('works');
	const [workspace, setWorkspace] = useState<WorkspaceMode>('studio');
	const [failedEmails, setFailedEmails] = useState(0);
	const [theme, setTheme] = useState<'light' | 'dark'>(readInitialTheme);

	useEffect(() => {
		document.documentElement.dataset.theme = theme;
		try {
			localStorage.setItem(THEME_KEY, theme);
		} catch { /* ignore */ }
	}, [theme]);

	const refreshSession = async () => {
		setLoading(true);
		setLoadError('');
		try {
			const next = await getSession();
			setSession(next);
			if (next.configured && next.authenticated) {
				listInquiries({ emailStatus: 'failed' })
					.then((rows) => setFailedEmails(rows.length))
					.catch(() => {});
			}
		} catch (err) {
			setLoadError(err instanceof Error ? err.message : 'No s’ha pogut verificar la sessió.');
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		void refreshSession();
	}, []);

	if (loading) {
		return (
			<main className="admin-login-wrap">
				<div className="admin-card admin-login-card">
					<h1 className="admin-title">nautilusceramica</h1>
					<p className="admin-subtitle">Comprovant sessió d’administració…</p>
				</div>
			</main>
		);
	}

	if (loadError) {
		return (
			<main className="admin-login-wrap">
				<div className="admin-card admin-login-card">
					<h1 className="admin-title">Error de connexió</h1>
					<p className="status-banner" data-tone="error" role="alert">{loadError}</p>
					<button type="button" className="btn btn-primary" onClick={() => void refreshSession()}>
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
		return <LoginView methods={session.methods} onAuthenticated={() => void refreshSession()} />;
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
						await logout();
						await refreshSession();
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
								onClick={async () => {
									await logout();
									await refreshSession();
								}}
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
					{tab === 'inquiries' && <InquiriesPanel onChanged={setFailedEmails} />}
				</DictionaryProvider>
			</main>
		</div>
	);
}

function LoginView({
	methods,
	onAuthenticated,
}: {
	methods: { cfAccess: boolean; passwordAuth: boolean };
	onAuthenticated: () => void;
}) {
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');

	const submit = async (event: React.FormEvent) => {
		event.preventDefault();
		setBusy(true);
		setError('');
		try {
			await login(email.trim(), password);
			onAuthenticated();
		} catch (err) {
			setError(err instanceof Error ? err.message : 'Credencials incorrectes.');
		} finally {
			setBusy(false);
		}
	};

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
								value={email}
								onChange={(e) => setEmail(e.target.value)}
								required
							/>
						</label>
						<label className="field">
							<span className="field-label">Contrasenya</span>
							<input
								type="password"
								autoComplete="current-password"
								value={password}
								onChange={(e) => setPassword(e.target.value)}
								required
							/>
						</label>
						{error && <p className="status-banner" data-tone="error" role="alert">{error}</p>}
						<button type="submit" className="btn btn-primary" disabled={busy}>
							{busy ? 'Entrant…' : 'Entrar al taller'}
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
