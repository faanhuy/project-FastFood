import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import CourierRoute from './components/CourierRoute';
import DriverLayout from './components/DriverLayout';
import { bootstrapAuth } from './services/api';
import LoginPage from './pages/LoginPage';
import ShipmentsPage from './pages/ShipmentsPage';
import AvailableShipmentsPage from './pages/AvailableShipmentsPage';
import ShipmentDetailPage from './pages/ShipmentDetailPage';
import CodPage from './pages/CodPage';
import NotificationsPage from './pages/NotificationsPage';
import ProfilePage from './pages/ProfilePage';
import FeedbackPage from './pages/FeedbackPage';

export default function App() {
  useEffect(() => {
    void bootstrapAuth();
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route
          element={
            <CourierRoute>
              <DriverLayout />
            </CourierRoute>
          }
        >
          <Route index element={<ShipmentsPage />} />
          <Route path="available" element={<AvailableShipmentsPage />} />
          <Route path="shipments/:id" element={<ShipmentDetailPage />} />
          <Route path="cod" element={<CodPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="feedback" element={<FeedbackPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
