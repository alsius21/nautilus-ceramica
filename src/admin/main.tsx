import React from 'react';
import { createRoot } from 'react-dom/client';
import './admin.css';
import { AdminApp } from './admin-app';

const root = document.getElementById('admin-root')!;
createRoot(root).render(<AdminApp />);
