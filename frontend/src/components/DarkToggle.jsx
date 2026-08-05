import React from 'react';
import { useTheme } from '../context/ThemeContext';
import { Sun, Moon } from 'lucide-react';

const DarkToggle = () => {
  const { darkMode, toggleTheme } = useTheme();

  return (
    <button
      onClick={toggleTheme}
      className="p-2.5 rounded-full bg-slate-800/80 dark:bg-slate-800/80 text-amber-400 dark:text-indigo-400 hover:bg-slate-700/80 transition-all shadow-md backdrop-blur-md border border-slate-700/50"
      title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
    >
      {darkMode ? <Sun className="w-5 h-5 text-amber-400 animate-spin-slow" /> : <Moon className="w-5 h-5 text-indigo-400" />}
    </button>
  );
};

export default DarkToggle;
