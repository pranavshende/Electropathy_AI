import React, { createContext, useContext, useState } from 'react';
import { DARK_TOKENS, LIGHT_TOKENS, ThemeTokens } from './tokens';

interface ThemeContextValue {
  tokens: ThemeTokens;
  isDark: boolean;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  tokens: LIGHT_TOKENS,
  isDark: false,
  toggleTheme: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isDark, setIsDark] = useState(false);
  const toggleTheme = () => setIsDark((prev) => !prev);
  return (
    <ThemeContext.Provider value={{ tokens: isDark ? DARK_TOKENS : LIGHT_TOKENS, isDark, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
