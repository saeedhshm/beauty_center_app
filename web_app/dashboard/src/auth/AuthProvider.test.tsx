import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n/I18nProvider';
import { DashboardShell } from '../layout/DashboardShell';
import { ServicesPage } from '../pages/ServicesPage';
import { errorBody, json } from '../test/http-stub';
import { AuthProvider } from './AuthProvider';
import { LoginPage } from './LoginPage';
import { ProtectedRoute } from './ProtectedRoute';
import { currentAccessToken, currentRefreshToken } from './session-store';

afterEach(() => vi.unstubAllGlobals());

it.each(['offline logout', 'rejected refresh', 'lost refresh response'])('clears protected data on %s before the next operator signs in', async (reason) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  let logins = 0;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith('/auth/login')) {
      logins++;
      return json({ data: {
        user: { id: `operator-${logins}`, name: `Operator ${logins}`, role: 'admin' },
        accessToken: `access-${logins}`, refreshToken: `refresh-${logins}`,
      } });
    }
    if (path.endsWith('/auth/logout')) throw new TypeError('offline');
    if (path.endsWith('/auth/refresh')) {
      if (reason === 'lost refresh response') throw new TypeError('refresh response lost');
      return errorBody('UNAUTHENTICATED', 401);
    }
    if (path.startsWith('/api/v1/admin/services?')) {
      const token = new Headers(init?.headers).get('Authorization');
      if (token === 'Bearer access-1' && path.includes('page=2')) return errorBody('UNAUTHENTICATED', 401);
      if (token !== 'Bearer access-1' && token !== 'Bearer access-2') return errorBody('UNAUTHENTICATED', 401);
      const name = token === 'Bearer access-1' ? 'First private service' : 'Second private service';
      return json({ data: {
        items: [{ id: 1, name, description: null, durationMin: 30, isActive: true }],
        pagination: { page: 1, limit: 20, hasNext: true },
      } });
    }
    throw new Error(`Unexpected route: ${path}`);
  }));
  const user = userEvent.setup();
  const signIn = async (phone: string) => {
    await user.type(await screen.findByLabelText('رقم الهاتف'), phone);
    await user.type(screen.getByLabelText('كلمة المرور'), 'Synthetic-password');
    await user.click(screen.getByRole('button', { name: 'تسجيل الدخول' }));
  };
  render(
    <QueryClientProvider client={client}>
      <I18nProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/services']}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<ProtectedRoute />}>
                <Route element={<DashboardShell />}>
                  <Route path="/services" element={<ServicesPage />} />
                </Route>
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
  await signIn('01000000001');
  expect(await screen.findByText('First private service')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: reason === 'offline logout' ? 'تسجيل الخروج' : 'التالي' }));
  expect(await screen.findByRole('heading', { name: 'مرحبًا بعودتك' })).toBeInTheDocument();
  expect(screen.queryByText('First private service')).not.toBeInTheDocument();
  expect(currentAccessToken()).toBeNull();
  expect(currentRefreshToken()).toBeNull();
  expect(client.getQueryCache().getAll()).toHaveLength(0);

  await signIn('01000000002');
  expect(await screen.findByText('Second private service')).toBeInTheDocument();
  expect(screen.queryByText('First private service')).not.toBeInTheDocument();
});
