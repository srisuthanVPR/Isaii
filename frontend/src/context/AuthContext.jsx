import React, { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [socket, setSocket] = useState(null);

  const fetchMe = async () => {
    const token = sessionStorage.getItem('gf_session_token') || localStorage.getItem('gf_session_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/auth/me');
      setUser(res.data.data.user);
      setProfile(res.data.data.profile);
    } catch {
      sessionStorage.removeItem('gf_session_token');
      localStorage.removeItem('gf_session_token');
      setUser(null);
      setProfile(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMe();
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    const socketUrl = import.meta.env.VITE_SOCKET_URL || (import.meta.env.DEV ? 'http://localhost:5000' : '');
    if (!socketUrl) return undefined;
    const token = sessionStorage.getItem('gf_session_token') || localStorage.getItem('gf_session_token');
    if (!token) return undefined;
    const s = io(socketUrl, { transports: ['websocket', 'polling'], auth: { token } });
    setSocket(s);
    return () => s.disconnect();
  }, [user?._id]);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { token, user: loggedInUser } = res.data.data;
    sessionStorage.setItem('gf_session_token', token);
    await fetchMe();
    return loggedInUser;
  };

  const register = async (payload) => {
    const res = await api.post('/auth/register', payload);
    const { token, user: newUser } = res.data.data;
    sessionStorage.setItem('gf_session_token', token);
    await fetchMe();
    return newUser;
  };

  const logout = () => {
    sessionStorage.removeItem('gf_session_token');
    localStorage.removeItem('gf_session_token');
    setUser(null);
    setProfile(null);
    if (socket) socket.disconnect();
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, socket, login, register, logout, refreshAuth: fetchMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
