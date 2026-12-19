import { apiBlob, apiRequest } from './client';
import type { AdminExpert, AdminExpertDetail, ApprovalStatus, PageEnvelope } from './types';

export interface ExpertFilters {
  page?: number;
  limit?: number;
  approvalStatus?: ApprovalStatus | 'all';
}

export function listExperts(filters: ExpertFilters = {}) {
  const params = new URLSearchParams();
  if (filters.page !== undefined) params.set('page', String(filters.page));
  if (filters.limit !== undefined) params.set('limit', String(filters.limit));
  if (filters.approvalStatus && filters.approvalStatus !== 'all') params.set('approvalStatus', filters.approvalStatus);
  const query = params.toString();
  return apiRequest<PageEnvelope<AdminExpert>>(`/api/v1/admin/experts${query ? `?${query}` : ''}`);
}

export function getExpert(id: string) {
  return apiRequest<AdminExpertDetail>(`/api/v1/admin/experts/${id}`);
}

export function approveExpert(id: string) {
  return apiRequest<unknown>(`/api/v1/admin/experts/${id}/approve`, { method: 'POST' });
}

export function suspendExpert(id: string) {
  return apiRequest<unknown>(`/api/v1/admin/experts/${id}/suspend`, { method: 'POST' });
}

export function getPortfolioImage(id: string) {
  return apiBlob(`/api/v1/admin/portfolio/${encodeURIComponent(id)}/file`);
}

export async function downloadIdentityDocument(id: string): Promise<{ blobUrl: string; contentType: string }> {
  const blob = await apiBlob(`/api/v1/admin/experts/${id}/identity-document/file`);
  return { blobUrl: URL.createObjectURL(blob), contentType: blob.type || 'application/octet-stream' };
}
