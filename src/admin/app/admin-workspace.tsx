import React, { useState } from 'react';
import { StudioEditor } from '../features/studio/studio-editor';
import type { BackofficeTab } from '../lib/constants';
import {
	useFailedInquiriesCountQuery,
	useLogoutMutation,
	useSessionQuery,
} from '../queries/cms';
import { setAdminTheme, toggleAdminTheme, useAdminTheme } from './admin-theme';
import { BackofficeShell } from './backoffice-shell';
import { LoginView } from './login-view';
import { SessionGate } from './session-gate';

type WorkspaceMode = 'studio' | 'backoffice';

export function AdminWorkspace() {
	const [tab, setTab] = useState<BackofficeTab>('works');
	const [workspace, setWorkspace] = useState<WorkspaceMode>('studio');
	const theme = useAdminTheme();

	const sessionQuery = useSessionQuery();
	const session = sessionQuery.data ?? null;
	const isAuthenticated = Boolean(session?.configured && session.authenticated);
	const failedEmailsQuery = useFailedInquiriesCountQuery(isAuthenticated);
	const failedEmails = failedEmailsQuery.data ?? 0;
	const logoutMutation = useLogoutMutation();

	if (sessionQuery.isLoading) {
		return <SessionGate status="loading" />;
	}

	if (sessionQuery.error) {
		const loadError =
			sessionQuery.error instanceof Error
				? sessionQuery.error.message
				: 'No s’ha pogut verificar la sessió.';
		return (
			<SessionGate
				status="error"
				errorMessage={loadError}
				onRetry={() => void sessionQuery.refetch()}
			/>
		);
	}

	if (!session || !session.configured) {
		return <SessionGate status="unconfigured" />;
	}

	if (!session.authenticated) {
		return <LoginView methods={session.methods} />;
	}

	if (workspace === 'studio') {
		return (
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
		);
	}

	return (
		<BackofficeShell
			tab={tab}
			onSelectTab={setTab}
			onOpenStudio={() => setWorkspace('studio')}
			theme={theme}
			onToggleTheme={toggleAdminTheme}
			publicSiteOrigin={session.publicSiteOrigin}
			failedEmails={failedEmails}
			canLogout={session.method === 'session'}
			logoutPending={logoutMutation.isPending}
			onLogout={() => void logoutMutation.mutateAsync()}
		/>
	);
}
