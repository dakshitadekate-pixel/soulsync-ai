import React from 'react';
import { Sparkles, Flame } from 'lucide-react';

export default function Navbar({ streak = 1, activeTab, setActiveTab }) {
  const mobileTabs = [
    { id: 'dashboard', label: 'Overview' },
    { id: 'friend', label: 'Friend' },
    { id: 'examiner', label: 'Examiner' },
    { id: 'social', label: 'Social' },
    { id: 'growth', label: 'Growth' },
  ];

  return (
    <>
    <header className="border-b border-slate-200/80 bg-white/95 backdrop-blur-md sticky top-0 z-50 px-3 sm:px-6 py-3 flex items-center justify-between">
      {/* Brand Logo & Name */}
      <div 
        onClick={() => setActiveTab('dashboard')}
        className="flex items-center gap-3 cursor-pointer group"
      >
        <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
          <Sparkles className="w-4 h-4 fill-white" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">
              Soul<span className="text-blue-600">Sync</span>
            </h1>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100">
              Safe Space
            </span>
          </div>
          <p className="text-xs text-slate-400">Personal Growth & Communication Hub</p>
        </div>
      </div>

      {/* Right Action Area */}
      <div className="flex items-center gap-3">
        {/* Daily Streak Indicator */}
        <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200/80 px-3 py-1.5 rounded-full text-xs font-semibold text-emerald-700">
          <Flame className="w-3.5 h-3.5 fill-emerald-500 text-emerald-600 animate-pulse" />
          <span>Day {streak}</span>
        </div>

        {/* User Space Pill */}
        <div className="flex items-center gap-2 bg-blue-50 hover:bg-blue-100/80 border border-blue-100 px-3 py-1.5 rounded-full cursor-pointer transition text-xs font-semibold text-blue-700">
          <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px] font-bold">
            D
          </div>
          <span className="hidden sm:inline">My Profile</span>
        </div>
      </div>
    </header>
    {/* Mobile Navigation Bar */}
    <nav className="md:hidden border-b border-slate-200/80 bg-white px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar sticky top-[57px] z-40">
      {mobileTabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
              isActive
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
    </>
  );
}
