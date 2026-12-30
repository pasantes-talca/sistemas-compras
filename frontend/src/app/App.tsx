import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '../features/auth/AuthContext'
import { LoginPage } from '../features/auth/LoginPage'
import { NewDocumentPage } from '../features/documents/NewDocumentPage'
import { SentDocumentsPage } from '../features/documents/SentDocumentsPage'
import { ProfilePage } from '../features/profile/ProfilePage'
import { SignaturesPage } from '../features/signatures/SignaturesPage'
import { UsersPage } from '../features/users/UsersPage'
import { Layout } from './Layout'
import { ProtectedRoute } from './ProtectedRoute'
import { SuperuserRoute } from './SuperuserRoute'

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route path="/documents/new" element={<NewDocumentPage />} />
              <Route path="/documents" element={<SentDocumentsPage />} />
              <Route path="/signatures" element={<SignaturesPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route element={<SuperuserRoute />}>
                <Route path="/users" element={<UsersPage />} />
              </Route>
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/documents/new" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
