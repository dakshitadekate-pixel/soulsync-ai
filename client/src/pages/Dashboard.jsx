import React from 'react';
import { getGrowthData } from '../utils/growthTracker';
import { 
  Sparkles, 
  HeartHandshake, 
  GraduationCap, 
  Users, 
  LineChart, 
  ArrowRight,
  BookOpen,
  Smile,
  Meh,
  Frown,
  Zap,
  Coffee
} from 'lucide-react';

const MOODS = [
  { id: 'happy', label: 'Good & Calm', icon: Smile, color: 'border-stone-900 bg-stone-900 text-white' },
  { id: 'peaceful', label: 'Quiet & Thinking', icon: Coffee, color: 'border-stone-900 bg-stone-900 text-white' },
  { id: 'lonely', label: 'Feeling Alone', icon: Frown, color: 'border-stone-900 bg-stone-900 text-white' },
  { id: 'nervous', label: 'Nervous / Anxious', icon: Meh, color: 'border-stone-900 bg-stone-900 text-white' },
  { id: 'energetic', label: 'Ready to Practice', icon: Zap, color: 'border-stone-900 bg-stone-900 text-white' },
];

export default function Dashboard({ setActiveTab, selectedMood, setSelectedMood }) {
  const growthData = getGrowthData();
  const journeyPct = Math.min(100, Math.max(7, Math.round((growthData.checkedInDays / growthData.goalDays) * 100)));
  return (
    <div className="space-y-8 max-w-5xl mx-auto pb-12 bg-white">
      {/* Warm Welcome Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-white via-blue-50/40 to-emerald-50/40 border border-slate-200/80 p-6 sm:p-8 shadow-xs">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-100 text-xs font-semibold mb-3">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            <span>A calm, judgement-free space for your thoughts</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-snug">
            Welcome back. <span className="text-blue-600">Take a deep breath.</span>
          </h2>
          <p className="text-slate-500 text-sm sm:text-base mt-2 leading-relaxed">
            There is no rush here. Whether you need a warm listener to talk about your day, want to practice for tomorrow's viva, or want to gain confidence speaking in groups—we take it one conversation at a time.
          </p>
        </div>
      </div>

      {/* Mood Check-In Widget */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              How is your heart feeling today?
            </h3>
            <p className="text-xs text-slate-400">
              Your AI companion will listen gently according to your mood.
            </p>
          </div>
          {selectedMood && (
            <span className="text-xs text-blue-700 bg-blue-50 border border-blue-100 px-3 py-1 rounded-full w-fit">
              Current state: <strong className="text-blue-800">{selectedMood.label}</strong>
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {MOODS.map((mood) => {
            const Icon = mood.icon;
            const isSelected = selectedMood?.id === mood.id;

            return (
              <button
                key={mood.id}
                onClick={() => setSelectedMood(mood)}
                className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                    : 'bg-slate-50/70 border-slate-200 text-slate-600 hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-white' : 'text-blue-500'}`} />
                <span className="text-xs font-semibold truncate">{mood.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Word of the Day & Journey Milestone */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Card 1: Pastel Mint Vocabulary Card */}
        <div className="md:col-span-2 p-6 rounded-2xl bg-emerald-50/65 border border-emerald-100 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="flex items-center gap-1.5 font-bold text-emerald-700">
                <BookOpen className="w-3.5 h-3.5 text-emerald-600" /> Word of the Day
              </span>
              <span className="bg-white text-emerald-700 border border-emerald-200/80 px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
                Communication Polish
              </span>
            </div>
            <h4 className="text-xl font-bold text-slate-900 flex items-baseline gap-2">
              Articulate <span className="text-xs font-normal text-slate-400 italic">/ɑːrˈtɪk.jə.lət/</span>
            </h4>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              <strong className="text-slate-900">Meaning:</strong> Being able to express thoughts and feelings clearly in words.
            </p>
            <div className="mt-4 p-3 rounded-xl bg-white border border-emerald-100 text-xs text-slate-700">
              <span className="text-emerald-700 font-semibold">Real Life Example:</span> Instead of saying <span className="line-through text-slate-400">"I don't know how to tell people what I feel"</span>, say <span className="text-slate-900 font-medium">"I am learning how to articulate my thoughts calmly."</span>
            </div>
          </div>
        </div>

        {/* Card 2: Pastel Sky Blue Journey Milestone */}
        <div className="p-6 rounded-2xl bg-blue-50/70 border border-blue-100 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-blue-700 mb-2 font-semibold">
              <span>{growthData.goalDays}-Day Journey</span>
              <span className="text-blue-700 bg-white px-2.5 py-0.5 rounded-full border border-blue-200">Day {growthData.streak}</span>
            </div>
            <h4 className="text-base font-bold text-slate-900">Your Practice Pace</h4>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Just one 5-minute conversation today keeps your confidence growing.
            </p>

            {/* Progress bar */}
            <div className="w-full bg-white rounded-full h-2.5 mt-5 overflow-hidden border border-blue-100">
              <div style={{ width: `${journeyPct}%` }} className="bg-blue-600 h-2.5 rounded-full transition-all" />
            </div>
          </div>

          <button 
            onClick={() => setActiveTab('growth')}
            className="mt-5 py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-xs cursor-pointer"
          >
            <span>Open Growth Diary</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* The Main Practice Arenas */}
      <section className="space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">Choose Where to Begin</h3>
          <p className="text-xs text-slate-500">Pick any section you want to practice in today.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Card 1: Companion (Sky Blue Pastel) */}
          <div className="p-5 rounded-2xl bg-blue-50/55 border border-blue-100 hover:border-blue-300 transition flex flex-col justify-between shadow-xs">
            <div>
              <div className="w-9 h-9 rounded-xl bg-white border border-blue-100 text-blue-600 flex items-center justify-center mb-3 shadow-xs">
                <HeartHandshake className="w-5 h-5 text-blue-600" />
              </div>
              <h4 className="font-bold text-slate-900 text-sm">
                1. Companion Friend
              </h4>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Vent your feelings, talk about your day, or practice normal casual chatting. Gives you a friendly word-upgrade report when you finish.
              </p>
            </div>
            <button
              onClick={() => setActiveTab('friend')}
              className="mt-5 w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-xs cursor-pointer"
            >
              <span>Talk with Companion</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Card 2: Oral Examiner (Lavender Violet Pastel) */}
          <div className="p-5 rounded-2xl bg-violet-50/65 border border-violet-100 hover:border-violet-300 transition flex flex-col justify-between shadow-xs">
            <div>
              <div className="w-9 h-9 rounded-xl bg-white border border-violet-100 text-violet-600 flex items-center justify-center mb-3 shadow-xs">
                <GraduationCap className="w-5 h-5 text-violet-600" />
              </div>
              <h4 className="font-bold text-slate-900 text-sm">
                2. Oral Examiner
              </h4>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Upload your college notes or syllabus PDF. The AI asks one question at a time and tells you how to frame answers for higher marks.
              </p>
            </div>
            <button
              onClick={() => setActiveTab('examiner')}
              className="mt-5 w-full py-2.5 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-xs cursor-pointer"
            >
              <span>Upload Notes & Start</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Card 3: Social Group (Soft Emerald Pastel) */}
          <div className="p-5 rounded-2xl bg-emerald-50/65 border border-emerald-100 hover:border-emerald-300 transition flex flex-col justify-between shadow-xs">
            <div>
              <div className="w-9 h-9 rounded-xl bg-white border border-emerald-100 text-emerald-600 flex items-center justify-center mb-3 shadow-xs">
                <Users className="w-5 h-5 text-emerald-600" />
              </div>
              <h4 className="font-bold text-slate-900 text-sm">
                3. Social Group & Debate
              </h4>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Practice WhatsApp-style group chats, debates, and multi-participant 3D video calls with customizable AI friends or invited guests.
              </p>
            </div>
            <button
              onClick={() => setActiveTab('social')}
              className="mt-5 w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-xs cursor-pointer"
            >
              <span>Join Group Chat</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Card 4: Growth Tracker (Soft Mint/Sky Pastel) */}
          <div className="p-5 rounded-2xl bg-sky-50/65 border border-sky-100 hover:border-sky-300 transition flex flex-col justify-between shadow-xs">
            <div>
              <div className="w-9 h-9 rounded-xl bg-white border border-sky-100 text-blue-600 flex items-center justify-center mb-3 shadow-xs">
                <LineChart className="w-5 h-5 text-blue-600" />
              </div>
              <h4 className="font-bold text-slate-900 text-sm">
                4. Personal Growth Vault
              </h4>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Review all the rich vocabulary words suggested to you across your chats. See your confidence score grow over 15 and 30 days.
              </p>
            </div>
            <button
              onClick={() => setActiveTab('growth')}
              className="mt-5 w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-xs cursor-pointer"
            >
              <span>View Word Bank</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
