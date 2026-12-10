import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import './admin.css';
import { AdminApp } from './app/admin-app';
import { createAdminQueryClient } from './queries/client';

const queryClient = createAdminQueryClient();
createRoot(document.getElementById('admin-root')!).render(
	<QueryClientProvider client={queryClient}>
		<AdminApp />
	</QueryClientProvider>,
);
