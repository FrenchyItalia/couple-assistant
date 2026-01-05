import React, { createContext, useState, useContext, useEffect } from 'react';
import { THEMES, DEFAULT_THEME } from './themes';
import Storage from './storage'; 

const ThemeContext = createContext();

export const ThemeProvider = ({ children }) => {
  const [theme, setTheme] = useState(DEFAULT_THEME);

  useEffect(() => {
    loadTheme();
  }, []);

  const loadTheme = async () => {
    try {
      const savedThemeId = await Storage.getItem('selectedTheme');
      if (savedThemeId && THEMES[savedThemeId]) {
        setTheme(THEMES[savedThemeId]);
      }
    } catch (error) {
      console.error('Error loading theme:', error);
    }
  };

  const changeTheme = async (themeId) => {
    try {
      const newTheme = THEMES[themeId];
      if (newTheme) {
        setTheme(newTheme);
        await Storage .setItem('selectedTheme', themeId);
      }
    } catch (error) {
      console.error('Error saving theme:', error);
    }
  };

  return (
    <ThemeContext.Provider value={{ theme, changeTheme, themes: THEMES }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return context;
};