import React, { createContext, useContext, useEffect, useState } from 'react';
import en from '../locales/en';
import ta from '../locales/ta';

const ThemeLangContext = createContext(null);

export function ThemeLangProvider({ children }) {
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('gf_theme') === 'dark');
  const [lang, setLang] = useState(() => localStorage.getItem('gf_lang') || 'en');

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('gf_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem('gf_lang', lang);
  }, [lang]);

  const t = lang === 'ta' ? ta : en;

  return (
    <ThemeLangContext.Provider value={{ darkMode, toggleDarkMode: () => setDarkMode((d) => !d), lang, setLang, t }}>
      {children}
    </ThemeLangContext.Provider>
  );
}

export function useThemeLang() {
  return useContext(ThemeLangContext);
}
