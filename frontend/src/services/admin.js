/**
 * Admin API. These screens need the server, so nothing here is cached
 * offline: every call goes straight to /api/admin.
 */
import { api } from './api.js';

const get = (url, params) => api.get(url, { params }).then((r) => r.data);
const post = (url, body) => api.post(url, body).then((r) => r.data);

export const adminApi = {
  overview: () => get('/admin/overview'),
  users: (params) => get('/admin/users', params),
  user: (id) => get(`/admin/users/${id}`),
  createUser: (body) => post('/admin/users', body),
  updateUser: (id, body) => api.patch(`/admin/users/${id}`, body).then((r) => r.data),
  disable: (id, reason) => post(`/admin/users/${id}/disable`, { reason }),
  enable: (id) => post(`/admin/users/${id}/enable`),
  signOut: (id) => post(`/admin/users/${id}/sign-out`),
  revokeSession: (id, sessionId) => api.delete(`/admin/users/${id}/sessions/${sessionId}`).then((r) => r.data),
  resetPassword: (id) => post(`/admin/users/${id}/reset-password`),
  deleteUser: (id, confirmEmail) => api.delete(`/admin/users/${id}`, { data: { confirmEmail } }),
  audit: (params) => get('/admin/audit', params),
  insights: (params) => get('/admin/insights', params),
  sync: (params) => get('/admin/sync', params),
  system: () => get('/admin/system'),
  maintenance: (task, days) => post('/admin/maintenance', { task, days }),
  settings: () => get('/admin/settings'),
  updateSettings: (body) => api.patch('/admin/settings', body).then((r) => r.data),
};

/** Sign-up availability and the announcement banner (no sign-in needed). */
export const appStatus = () => api.get('/app/status', { timeout: 8_000 }).then((r) => r.data);
