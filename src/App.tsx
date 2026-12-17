import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RequireWorkspace } from './components/RequireWorkspace';
import { WorkspaceProvider } from './context/WorkspaceContext';
import LandingPage from './pages/LandingPage';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';
import AuthPage from './pages/AuthPage';
import DashboardPage from './pages/DashboardPage';
import ChannelsPage from './pages/ChannelsPage';
import ChannelAnalyzerPage from './pages/ChannelAnalyzerPage';
import ReusedContentPage from './pages/ReusedContentPage';
import CopyrightCenterPage from './pages/CopyrightCenterPage';
import GrowthOptimizerPage from './pages/GrowthOptimizerPage';
import UploadTimePage from './pages/UploadTimePage';
import SeoStudioPage from './pages/SeoStudioPage';
import ThumbnailStudioPage from './pages/ThumbnailStudioPage';
import TrendsPage from './pages/TrendsPage';
import CompetitorsPage from './pages/CompetitorsPage';
import ContentPlannerPage from './pages/ContentPlannerPage';
import AiAssistantPage from './pages/AiAssistantPage';
import ReportsPage from './pages/ReportsPage';
import NotificationsPage from './pages/NotificationsPage';
import SettingsPage from './pages/SettingsPage';
import BillingPage from './pages/BillingPage';
import HowToUsePage from './pages/HowToUsePage';
import CommunityStudioPage from './pages/CommunityStudioPage';
import CreatorWorkspacePage from './pages/CreatorWorkspacePage';
import WhatsAppInboxPage from './pages/WhatsAppInboxPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import { RequireAdmin } from './components/RequireAdmin';
import { ElfsightPopup } from './components/ElfsightPopup';

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
            <Route path="/login" element={<AuthPage mode="login" />} />
            <Route path="/register" element={<AuthPage mode="register" />} />

            <Route path="/how-to-use" element={<RequireWorkspace><HowToUsePage /></RequireWorkspace>} />
            <Route path="/dashboard" element={<RequireWorkspace><DashboardPage /></RequireWorkspace>} />
            <Route path="/channels" element={<RequireWorkspace><ChannelsPage /></RequireWorkspace>} />
            <Route path="/channels/analyzer" element={<RequireWorkspace><ChannelAnalyzerPage /></RequireWorkspace>} />
            <Route path="/reused-content" element={<RequireWorkspace><ReusedContentPage /></RequireWorkspace>} />
            <Route path="/copyright-center" element={<RequireWorkspace><CopyrightCenterPage /></RequireWorkspace>} />
            <Route path="/growth-optimizer" element={<RequireWorkspace><GrowthOptimizerPage /></RequireWorkspace>} />
            <Route path="/upload-time" element={<RequireWorkspace><UploadTimePage /></RequireWorkspace>} />
            <Route path="/seo-studio" element={<RequireWorkspace><SeoStudioPage /></RequireWorkspace>} />
            <Route path="/thumbnail-studio" element={<RequireWorkspace><ThumbnailStudioPage /></RequireWorkspace>} />
            <Route path="/trends" element={<RequireWorkspace><TrendsPage /></RequireWorkspace>} />
            <Route path="/competitors" element={<RequireWorkspace><CompetitorsPage /></RequireWorkspace>} />
            <Route path="/content-planner" element={<RequireWorkspace><ContentPlannerPage /></RequireWorkspace>} />
            <Route path="/ai-assistant" element={<RequireWorkspace><AiAssistantPage /></RequireWorkspace>} />
            <Route path="/community-studio" element={<RequireWorkspace><CommunityStudioPage /></RequireWorkspace>} />
            <Route path="/creator-workspace" element={<RequireWorkspace><CreatorWorkspacePage /></RequireWorkspace>} />
            <Route path="/reports" element={<RequireWorkspace><ReportsPage /></RequireWorkspace>} />
            <Route path="/notifications" element={<RequireWorkspace><NotificationsPage /></RequireWorkspace>} />
            <Route path="/settings" element={<RequireWorkspace><SettingsPage /></RequireWorkspace>} />
            <Route path="/billing" element={<RequireWorkspace><BillingPage /></RequireWorkspace>} />
            <Route path="/pay/plan/creator" element={<RequireWorkspace><BillingPage /></RequireWorkspace>} />
            <Route path="/admin" element={<RequireWorkspace><RequireAdmin><AdminDashboardPage /></RequireAdmin></RequireWorkspace>} />
            <Route path="/admin/whatsapp" element={<RequireWorkspace><RequireAdmin><WhatsAppInboxPage /></RequireAdmin></RequireWorkspace>} />
            <Route path="/whatsapp-inbox" element={<Navigate to="/admin/whatsapp" replace />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <ElfsightPopup />
        </BrowserRouter>
      </WorkspaceProvider>
    </ErrorBoundary>
  );
}
