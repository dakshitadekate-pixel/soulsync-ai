import React, { useState } from 'react';
import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import FriendChat from './pages/FriendChat';
import OralExaminer from './pages/OralExaminer';
import SocialGroup from './pages/SocialGroup';
import GrowthTracker from './pages/GrowthTracker';
import { getGrowthData } from './utils/growthTracker';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-xl mx-auto my-12 p-6 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 space-y-3">
          <h3 className="text-base font-bold">Something went wrong on this screen</h3>
          <pre className="text-xs bg-white p-3 rounded-xl border border-rose-200 overflow-auto">
            {this.state.error?.message || String(this.state.error)}
          </pre>
          <button
            onClick={() => this.setState({ hasError: false, error: null })}
            className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
          >
            Try Again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('socialRoom')) {
      return 'social';
    }
    return 'dashboard';
  });
  const [streak, setStreak] = useState(() => getGrowthData().streak || 1);
  const [selectedMood, setSelectedMood] = useState({
    id: 'happy',
    label: 'Good & Calm',
  });

  const ArenaPlaceholder = ({ title, icon: Icon, color, description, nextModule }) => (
    <div className="max-w-2xl mx-auto p-8 rounded-2xl bg-white border border-stone-200/90 text-center space-y-5 shadow-xs my-8">
      <div className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center ${color} bg-stone-100 border border-stone-200 shadow-xs`}>
        <Icon className="w-7 h-7" />
      </div>
      <div>
        <h2 className="text-xl font-bold text-stone-900">{title}</h2>
        <p className="text-xs text-stone-500 mt-2 max-w-md mx-auto leading-relaxed">{description}</p>
      </div>
      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-100 text-stone-700 text-xs font-medium">
        <Sparkles className="w-3.5 h-3.5 text-amber-600" />
        <span>Ready for {nextModule}</span>
      </div>
      <div>
        <button
          onClick={() => setActiveTab('dashboard')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium transition shadow-xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Overview</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col font-sans overflow-x-hidden">
      <Navbar 
        streak={streak} 
        activeTab={activeTab} 
        setActiveTab={setActiveTab} 
      />

      <div className="flex-1 flex overflow-hidden">
        <Sidebar 
          activeTab={activeTab} 
          setActiveTab={setActiveTab} 
        />

        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-3 sm:p-6 lg:p-8">
          <ErrorBoundary key={activeTab}>
          {activeTab === 'dashboard' && (
            <Dashboard 
              setActiveTab={setActiveTab} 
              selectedMood={selectedMood} 
              setSelectedMood={setSelectedMood} 
            />
          )}

          {/* Module 3: Active AI Companion Room with Integrated 3D Talking Avatar & Camera */}
          {activeTab === 'friend' && (
            <FriendChat 
              setActiveTab={setActiveTab} 
              selectedMood={selectedMood} 
            />
          )}

          {/* Module 4: Oral Concept Mentor & Notes Video Call Room */}
          {activeTab === 'examiner' && (
            <OralExaminer 
              setActiveTab={setActiveTab} 
              onBack={() => setActiveTab('dashboard')} 
            />
          )}

          {/* Module 5: Social Group & Group Video Call Arena */}
          {activeTab === 'social' && (
            <SocialGroup 
              setActiveTab={setActiveTab} 
              onBack={() => setActiveTab('dashboard')} 
            />
          )}

          {/* Module 6: Personal Growth Tracker, Mistake Radar & Power Words Vault */}
          {activeTab === 'growth' && (
            <GrowthTracker 
              setActiveTab={setActiveTab} 
              setStreak={setStreak} 
            />
          )}
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
