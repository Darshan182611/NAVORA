import { Navigate, Route, Routes } from 'react-router-dom';
import { ApprovalCenterPage } from './features/approvals/ApprovalCenterPage';
import { WorkflowAuditHistoryPage } from './features/audit/WorkflowAuditHistoryPage';
import { LoginPage } from './features/auth/LoginPage';
import { CommandCenterPage } from './features/command-center/CommandCenterPage';
import { PaymentInvestigationPage } from './features/payments/PaymentInvestigationPage';
import { ProductComparisonPage } from './features/products/ProductComparisonPage';
import { IntentProcessingPage } from './features/workflows/IntentProcessingPage';
import { AuthProvider } from './hooks/useAuth';
import { ProtectedRoute } from './routes/ProtectedRoute';

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<CommandCenterPage />} />
          <Route path="/intent" element={<IntentProcessingPage />} />
          <Route path="/products" element={<ProductComparisonPage />} />
          <Route path="/payments" element={<PaymentInvestigationPage />} />
          <Route path="/approvals" element={<ApprovalCenterPage />} />
          <Route path="/history" element={<WorkflowAuditHistoryPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
