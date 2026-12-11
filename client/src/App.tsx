import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { HomePage } from './pages/HomePage';
import { OrgLoginPage } from './pages/OrgLoginPage';
import { OrgRegisterPage } from './pages/OrgRegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { CreateEventPage } from './pages/CreateEventPage';
import { EventStudioPage } from './pages/EventStudioPage';
import { PublicEventPage } from './pages/PublicEventPage';
import { RegistrationConfirmationPage } from './pages/RegistrationConfirmationPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

function RequireOrgRoute({ children }: { children: React.ReactNode }) {
  const { org, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-slate-500">
        Loading workspace...
      </div>
    );
  }
  if (!org) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="min-h-screen bg-slate-50 text-slate-900">
          <Navbar />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<OrgLoginPage />} />
            <Route path="/register" element={<OrgRegisterPage />} />

            <Route
              path="/dashboard"
              element={
                <RequireOrgRoute>
                  <DashboardPage />
                </RequireOrgRoute>
              }
            />
            <Route
              path="/events/new"
              element={
                <RequireOrgRoute>
                  <CreateEventPage />
                </RequireOrgRoute>
              }
            />
            <Route
              path="/events/:id/manage"
              element={
                <RequireOrgRoute>
                  <EventStudioPage />
                </RequireOrgRoute>
              }
            />

            <Route path="/event/:slug" element={<PublicEventPage />} />
            <Route path="/registration/:code" element={<RegistrationConfirmationPage />} />

            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/admin" element={<AdminDashboardPage />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
