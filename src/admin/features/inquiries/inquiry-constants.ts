import type { InquiryRecord } from '../../lib/api';

export const WORKFLOW_LABELS: Record<InquiryRecord['workflowStatus'], string> = {
	new: 'Nova',
	replied: 'Resposta',
	reserved: 'Reservada',
	closed: 'Tancada',
	spam: 'Spam',
};

export const EMAIL_STATUS_LABELS: Record<InquiryRecord['emailStatus'], string> = {
	sent: 'Enviat',
	failed: 'Error d’enviament',
	pending: 'Pendent',
};
