import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/layout/ProtectedRoute';
import DashboardLayout from './components/layout/DashboardLayout';

// Existing pages (keep using existing files)
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import VerifyOTP from './pages/VerifyOTP';
import Landing from './pages/Landing';
import Dashboard from './pages/Dashboard';
import IntelligenceAnalyzer from './pages/IntelligenceAnalyzer';
import CrimeForecast from './pages/CrimeForecast';
import CriminalRegistry from './pages/CriminalRegistry';
import BehaviorProfiler from './pages/BehaviorProfiler';
import CaseInvestigation from './pages/CaseInvestigation';
import AuditLogDashboard from './pages/AuditLogDashboard';
import DocumentApprovals from './pages/DocumentApprovals';
import DigitalEvidenceVault from './pages/DigitalEvidenceVault';

function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-otp" element={<VerifyOTP />} />
          
          <Route path="/dashboard" element={
            <ProtectedRoute>
              <DashboardLayout>
                <Dashboard />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          
          <Route path="/intelligence" element={
            <ProtectedRoute>
              <DashboardLayout>
                <IntelligenceAnalyzer />
              </DashboardLayout>
            </ProtectedRoute>
          } />

          <Route path="/forecast" element={
            <ProtectedRoute>
              <DashboardLayout>
                <CrimeForecast />
              </DashboardLayout>
            </ProtectedRoute>
          } />

          <Route path="/registry" element={
            <ProtectedRoute>
              <DashboardLayout>
                <CriminalRegistry />
              </DashboardLayout>
            </ProtectedRoute>
          } />

          <Route path="/profiler" element={
            <ProtectedRoute>
              <DashboardLayout>
                <BehaviorProfiler />
              </DashboardLayout>
            </ProtectedRoute>
          } />

          <Route path="/cases" element={
            <ProtectedRoute>
              <DashboardLayout>
                <CaseInvestigation />
              </DashboardLayout>
            </ProtectedRoute>
          } />

          <Route path="/audit-logs" element={
            <ProtectedRoute>
              <DashboardLayout>
                <AuditLogDashboard />
              </DashboardLayout>
            </ProtectedRoute>
          } />

          <Route path="/approvals" element={
            <ProtectedRoute>
              <DashboardLayout>
                <DocumentApprovals />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          
          <Route path="/vault" element={
            <ProtectedRoute>
              <DashboardLayout>
                <DigitalEvidenceVault />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          
          {/* We also need a dummy Profile and FIR route just so the links don't break. I'll point them to Dashboard or CaseInvestigation for now. */}
          <Route path="/firs" element={
            <ProtectedRoute>
              <DashboardLayout>
                <CaseInvestigation />
              </DashboardLayout>
            </ProtectedRoute>
          } />

          <Route path="/profile" element={
            <ProtectedRoute>
              <DashboardLayout>
                <Dashboard />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;