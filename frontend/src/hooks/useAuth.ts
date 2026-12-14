import { useContext } from 'react';
import { AuthContext, type AuthContextValue } from '../context/AuthContext';

/** The logged-in user and the login/register/logout actions. */
export function useAuth(): AuthContextValue {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside <AuthProvider>');
  return auth;
}
