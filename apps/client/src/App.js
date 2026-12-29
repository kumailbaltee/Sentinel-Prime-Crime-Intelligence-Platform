import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { GoogleOAuthProvider } from '@react-oauth/google';

import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import LandingPage from './pages/LandingPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import OTPVerificationPage from './pages/OTPVerificationPage';
import UnauthorizedPage from './pages/UnauthorizedPage';
import DashboardPage from './pages/DashboardPage';
import ProtectedRoute from './components/auth/ProtectedRoute';
import RoleRoute from './components/auth/RoleRoute';

import ForecastPage from './pages/ForecastPage';
import ThreatPage from './pages/ThreatPage';
import ProfilerPage from './pages/ProfilerPage';
import WatchlistPage from './pages/WatchlistPage';
import RegistryPage from './pages/RegistryPage';

import CasesPage from './pages/CasesPage';
import CaseDetailPage from './pages/CaseDetailPage';
import MyFIRsPage from './pages/MyFIRsPage';
import UserManagement from './pages/UserManagement';
import AccessRequestsPage from './pages/AccessRequestsPage';
import EvidenceVaultPage from './pages/EvidenceVaultPage';
import FieldOperationsPage from './pages/FieldOperationsPage';
import PersonnelPage from './pages/PersonnelPage';
import DutyRosterPage from './pages/DutyRosterPage';
import ResourcesPage from './pages/ResourcesPage';
import AuditLogsPage from './pages/AuditLogsPage';
import PermissionsPage from './pages/PermissionsPage';
import SecureCommunicationsPage from './pages/SecureCommunicationsPage';
import EmergencyResponsePage from './pages/EmergencyResponsePage';
import CommandDashboardPage from './pages/CommandDashboardPage';
import OfficerWorkspace from './pages/OfficerWorkspace';
import AnalystWorkspace from './pages/AnalystWorkspace';
import CommanderWorkspace from './pages/CommanderWorkspace';
import AdminWorkspace from './pages/AdminWorkspace';

export default function App() {
    return (
        <GoogleOAuthProvider clientId={(process.env.REACT_APP_GOOGLE_CLIENT_ID || '').trim()}>
            <AuthProvider>
                <Router>
                    <Routes>
                        {/* ── Public ─────────────────────────────────────────── */}
                        <Route path="/" element={<LandingPage />} />
                        <Route path="/login" element={<LoginPage />} />
                        <Route path="/register" element={<RegisterPage />} />
                        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                        <Route path="/reset-password" element={<ResetPasswordPage />} />
                        <Route path="/verify-otp" element={<OTPVerificationPage />} />
                        <Route path="/unauthorized" element={<UnauthorizedPage />} />

                        {/* ── The role's own dashboard ───────────────────────── */}
                        <Route path="/dashboard" element={
                            <ProtectedRoute>
                                <DashboardPage />
                            </ProtectedRoute>
                        } />

                        {/* ── Officer: assigned work, field operations ───────── */}
                        <Route path="/my-work" element={
                            <ProtectedRoute>
                                <RoleRoute permission="cases.read" roles={['Officer', 'Analyst', 'Commander']}>
                                    <OfficerWorkspace />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />

                        {/* ── Analyst: analysis, forecasting, intelligence ───── */}
                        <Route path="/analysis" element={
                            <ProtectedRoute>
                                <RoleRoute permission="forecast.predict" roles={['Analyst', 'Commander']}>
                                    <AnalystWorkspace />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />

                        {/* ── Commander: operational oversight ────────────────── */}
                        <Route path="/command" element={
                            <ProtectedRoute>
                                <RoleRoute permission="operations.plan" roles={['Commander']}>
                                    <CommanderWorkspace />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />

                        {/* ── Admin: user account management only ────────────── */}
                        <Route path="/administration" element={
                            <ProtectedRoute>
                                <RoleRoute permission="users.read" roles={['Admin']}>
                                    <AdminWorkspace />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />

                        {/* ── Module 2 — Crime Forecast Engine ─────────────────── */}
                        <Route path="/forecast" element={
                            <ProtectedRoute>
                                <RoleRoute permission="forecast.read">
                                    <ForecastPage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />

                        {/* ── Module 3 — Threat Intelligence Analyzer ───────────── */}
                        <Route path="/threat" element={
                            <ProtectedRoute>
                                <RoleRoute permission="threat.read">
                                    <ThreatPage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />

                        {/* ── Module 4 — Criminal Behaviour Profiler ──────────── */}
                        <Route path="/profiler" element={
                            <ProtectedRoute>
                                <RoleRoute permission="profiler.read">
                                    <ProfilerPage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />
                        <Route path="/profiler/watchlist" element={
                            <ProtectedRoute>
                                <RoleRoute permission="profiler.watchlist">
                                    <WatchlistPage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />

                        {/* ── Module 5 — Criminal Intelligence Registry ────────── */}
                        <Route path="/registry" element={
                            <ProtectedRoute>
                                <RoleRoute permission="registry.read">
                                    <RegistryPage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />

                        {/* ── Module 6 — Case & Investigation Management ──────── */}
                        <Route path="/cases" element={
                            <ProtectedRoute>
                                <RoleRoute permission="cases.read">
                                    <CasesPage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />
                        <Route path="/cases/:id" element={
                            <ProtectedRoute>
                                <RoleRoute permission="cases.read">
                                    <CaseDetailPage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />
                        {/* The officer's own registered reports */}
                        <Route path="/my-firs" element={
                            <ProtectedRoute>
                                <RoleRoute permission="cases.create" roles={['Officer', 'Commander']}>
                                    <MyFIRsPage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />

                        {/* ── Module 7 — Digital Evidence Vault ────────────────── */}
                        <Route path="/vault" element={
                            <ProtectedRoute>
                                <RoleRoute permission="vault.read">
                                    <EvidenceVaultPage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />

                        {/* ── Module 8 — Field Operations Command Center ───────── */}
                        <Route path="/operations" element={
                            <ProtectedRoute>
                                <RoleRoute permission="operations.read">
                                    <FieldOperationsPage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />

                        {/* ── Module 9 — Personnel & Resource Management ───────── */}
                        <Route path="/personnel" element={
                            <ProtectedRoute>
                                <RoleRoute permission="personnel.read">
                                    <PersonnelPage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />
                        <Route path="/roster" element={
                            <ProtectedRoute>
                                <RoleRoute permission="roster.read">
                                    <DutyRosterPage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />
                        <Route path="/resources" element={
                            <ProtectedRoute>
                                <RoleRoute permission="resources.read">
                                    <ResourcesPage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />

                        {/* ── Module 10 — Secure Inter-Agency Communication ── */}
                        <Route path="/communications" element={
                            <ProtectedRoute>
                                <RoleRoute permission="comm.read">
                                    <SecureCommunicationsPage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />

                        {/* ── Module 11 — Emergency Response & Alert System ─── */}
                        <Route path="/emergency" element={
                            <ProtectedRoute>
                                <RoleRoute permission="emergency.read">
                                    <EmergencyResponsePage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />

                        {/* ── Module 12 — Command Intelligence Dashboard ────── */}
                        <Route path="/command-dashboard" element={
                            <ProtectedRoute>
                                <RoleRoute permission="dashboard.read">
                                    <CommandDashboardPage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />

                        {/* ── Administration: the record of registered users ───── */}
                        <Route path="/audit" element={
                            <ProtectedRoute>
                                <RoleRoute permission="audit.read" roles={['Admin']}>
                                    <AuditLogsPage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />
                        <Route path="/permissions" element={
                            <ProtectedRoute>
                                <RoleRoute permission="permissions.read" roles={['Admin']}>
                                    <PermissionsPage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />
                        <Route path="/admin/users" element={
                            <ProtectedRoute>
                                <RoleRoute permission="users.read" roles={['Admin']}>
                                    <UserManagement />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />
                        <Route path="/admin/requests" element={
                            <ProtectedRoute>
                                <RoleRoute permission="users.approve" roles={['Admin']}>
                                    <AccessRequestsPage />
                                </RoleRoute>
                            </ProtectedRoute>
                        } />

                        <Route path="*" element={<Navigate to="/dashboard" />} />
                    </Routes>
            </Router>
        </AuthProvider>
        </GoogleOAuthProvider>
    );
}
