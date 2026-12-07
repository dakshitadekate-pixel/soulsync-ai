import React from 'react';
import { 
  Compass, 
  HeartHandshake, 
  GraduationCap, 
  Users, 
  LineChart, 
  ChevronRight
} from 'lucide-react';

export const NAV_ITEMS = [
  {
    id: 'dashboard',
    label: 'Overview',
    description: 'Daily check-in & launchpad',
    icon: Compass,
    iconColor: 'text-stone-700',
  },
  {
    id: 'friend',
    label: 'Companion Friend',
    description: 'Real-time video call & chat',
    icon: HeartHandshake,
    iconColor: 'text-rose-600',
  },
  {
    id: 'examiner',
    label: 'Oral Examiner',
    description: 'PDF notes viva & critiques',
    icon: GraduationCap,
    iconColor: 'text-indigo-600',
  },
  {
    id: 'social',
    label: 'Social Group',
    description: 'Chat & group video call',
    icon: Users,
    iconColor: 'text-emerald-600',
  },
  {
    id: 'growth',
    label: 'Growth Tracker',
    description: '15/30-day vocabulary vault',
    icon: LineChart,
    iconColor: 'text-blue-600',
  },
];

export default function Sidebar({ activeTab, setActiveTab }) {
  return (
    <aside className="w-64 border-r border-slate-200/80 bg-white p-4 flex flex-col justify-between hidden md:flex shrink-0">
      <div className="space-y-1">
        <p className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
          Practice Arenas
        </p>

        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left transition-all group cursor-pointer ${
                isActive
                  ? 'bg-blue-600 text-white font-medium shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-blue-50/70'
              }`}
            >
              <div className={`p-1.5 rounded-lg ${isActive ? 'bg-white/15 text-white' : item.iconColor}`}>
                <Icon className="w-4 h-4" />
              </div>

              <div className="flex-1 truncate">
                <div className="text-sm font-medium truncate leading-tight">
                  {item.label}
                </div>
                <div className={`text-[11px] truncate mt-0.5 ${isActive ? 'text-blue-100' : 'text-slate-400'}`}>
                  {item.description}
                </div>
              </div>

              {isActive && (
                <ChevronRight className="w-3.5 h-3.5 text-blue-100 shrink-0" />
              )}
            </button>
          );
        })}
      </div>
    </aside>
  );
}
