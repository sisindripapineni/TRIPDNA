import React from 'react';
import { useTheme } from '../context/ThemeContext';
import { Sun, Moon } from 'lucide-react';

const DarkToggle = ({ transparentMode = false }) => {
  const { darkMode, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={darkMode ? 'Switch to light editorial theme' : 'Switch to dark charcoal theme'}
      title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      className={`p-2 rounded-full transition-colors border ${
        transparentMode
          ? 'bg-[#F6F3EB]/10 hover:bg-[#F6F3EB]/20 text-[#F6F3EB] border-[#F6F3EB]/25'
          : 'bg-[#EFEAE0] dark:bg-[#1D2421] text-[#142D27] dark:text-[#CBB89E] border-[#CBB89E]/60 dark:border-[#CBB89E]/20 hover:border-[#C7754E]'
      }`}
    >
      {darkMode ? <Sun className="w-4 h-4 text-[#C7754E]" /> : <Moon className="w-4 h-4" />}
    </button>
  );
};

export default DarkToggle;
