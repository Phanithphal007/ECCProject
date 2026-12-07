import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

/**
 * ECC EduManage — Protected Route Guard
 * Enforces authenticated session and backend-verified role authorization.
 * Prevents unauthorized access, content flash, and handles return URL redirection.
 */
export const ProtectedRoute = ({ children, requiredRole = 'admin' }) => {
  const { user, role, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  // 1. Session check in progress -> Show clean loading spinner, prevent content flashing
  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white p-6">
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Verifying administrative credentials...</p>
      </div>
    );
  }

  // 2. Unauthenticated user -> Redirect to /login, preserving target URL for post-login redirection
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // 3. Authenticated but unauthorized role -> Deny access & redirect to appropriate space
  const currentRole = role || user.role;
  const allowedRoles = Array.isArray(requiredRole) ? requiredRole : [requiredRole];
  // Allow administrative staff (both admin and teacher) when requiredRole is strictly 'admin'
  const effectiveAllowedRoles = requiredRole === 'admin'
    ? ['admin', 'teacher']
    : allowedRoles;

  if (requiredRole && !effectiveAllowedRoles.includes(currentRole)) {
    if (currentRole === 'admin' || currentRole === 'teacher') {
      return <Navigate to="/admin/dashboard" replace />;
    }
    if (currentRole === 'parent') {
      return <Navigate to="/parent/dashboard" replace />;
    }
    if (currentRole === 'student') {
      return <Navigate to="/student/dashboard" replace />;
    }
    return <Navigate to="/" replace />;
  }

  // 4. Authorized -> Render children (e.g. AdminLayout)
  return children;
};

