import {
  createContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
  type ReactNode,
} from 'react';
import axios from 'axios';
import api from '../utils/axios';
import { apiPaths } from '../utils/apiPaths';
import type { User, UserContextType } from '../types';

export const UserContext = createContext<UserContextType>({
  user: null,
  loading: true,
  isAdmin: false,
  isMember: false,
  updateUser: () => {},
  clearUser: () => {},
});

const UserProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const hasFetchedRef = useRef(false);

  useEffect(() => {
    if (hasFetchedRef.current) return;

    const token = localStorage.getItem('token');
    if (!token) {
      setLoading(false);
      hasFetchedRef.current = true;
      return;
    }

    const fetchUser = async () => {
      try {
        hasFetchedRef.current = true;
        const response = await api.get(apiPaths.AUTH.GET_USER_PROFILE);
        const userData = response?.data;
        if (!userData || typeof userData !== 'object' || userData._id == null) {
          console.error('Error fetching user: invalid profile payload');
          localStorage.removeItem('token');
          hasFetchedRef.current = false;
          return;
        }
        setUser(userData as User);
      } catch (error) {
        console.error('Error fetching user:', error);
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          localStorage.removeItem('token');
        }
        hasFetchedRef.current = false;
      } finally {
        setLoading(false);
      }
    };

    void fetchUser();
  }, []);

  const updateUser = useCallback((userData: User & { token?: string }) => {
    setUser((prevUser) => {
      if (
        prevUser &&
        prevUser._id === userData._id &&
        prevUser.email === userData.email &&
        prevUser.name === userData.name &&
        prevUser.role === userData.role &&
        prevUser.profileImageUrl === userData.profileImageUrl &&
        prevUser.weeklyCapacityHours === userData.weeklyCapacityHours
      ) {
        return prevUser;
      }
      return { ...prevUser, ...userData };
    });
    if (userData.token) {
      localStorage.setItem('token', userData.token);
    }
    setLoading(false);
  }, []);

  const clearUser = useCallback(() => {
    setUser(null);
    localStorage.removeItem('token');
    hasFetchedRef.current = false;
  }, []);

  const isAdmin = user?.role === 'Admin';
  const isMember = user?.role === 'Member';

  const value = useMemo<UserContextType>(
    () => ({
      user,
      loading,
      isAdmin,
      isMember,
      updateUser,
      clearUser,
    }),
    [user, loading, isAdmin, isMember, updateUser, clearUser],
  );

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
};

export default UserProvider;
