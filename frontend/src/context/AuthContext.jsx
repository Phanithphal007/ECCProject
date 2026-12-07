import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authService } from '../services/authService';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Initialize and verify session on application startup
  useEffect(() => {
    let isMounted = true;

    const initAuth = async () => {
      try {
        const verifiedUser = await authService.getMe();
        if (isMounted) {
          if (verifiedUser) {
            setUser(verifiedUser);
            setRole(verifiedUser.role);
          } else {
            setUser(null);
            setRole(null);
          }
        }
      } catch (err) {
        console.warn('Session restoration failed:', err);
        if (isMounted) {
          setUser(null);
          setRole(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    initAuth();

    return () => {
      isMounted = false;
    };
  }, []);

  const isAuthenticated = Boolean(user && user.id);

  const login = async (credentials) => {
    const res = await authService.login(credentials);
    setUser(res.user);
    setRole(res.user.role);
    return res;
  };

  const demoLogin = async (targetRole) => {
    const res = await authService.demoLogin(targetRole);
    setUser(res.user);
    setRole(res.user.role);
    return res;
  };

  const register = async (data) => {
    const res = await authService.register(data);
    setUser(res.user);
    setRole(res.user.role);
    return res;
  };

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
    setRole(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        isAuthenticated,
        isLoading,
        login,
        demoLogin,
        register,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
