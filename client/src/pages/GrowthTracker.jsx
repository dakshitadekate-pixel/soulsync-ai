import React, { useState, useEffect } from 'react';
import {
  LineChart,
  TrendingUp,
  BookOpen,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  Flame,
  Volume2,
  Plus,
  Search,
  Award,
  ArrowRight,
  Calendar,
  Gamepad2,
  RefreshCw,
  ArrowLeft
} from 'lucide-react';
import {
  getGrowthData,
  setGoalHorizon,
  completeDailyPractice,
  addPowerWord,
  toggleWordMastered,
  toggleMistakeMastered
} from '../utils/growthTracker';

const API_BASE = 'http://localhost:5000';

const QUIZ_QUESTIONS = [
  {
    id: 'q1',
    prompt: 'Instead of saying "We will profit from this opportunity", which Power Word sounds sharper?',
    options: ['leverage', 'consume', 'manage', 'happen'],
    answer: 'leverage',
    explanation: '"Leverage" means using something effectively to gain maximum advantage.'
  },
  {
    id: 'q2',
    prompt: 'Fix this sentence: "She didn\'t knew the answer in yesterday\'s viva."',
    options: ['didn\'t know', 'didn\'t known', 'wasn\'t knew', 'not know'],
    answer: 'didn\'t know',
    explanation: 'After "did" or "didn\'t", always use the base verb ("know").'
  },
  {
    id: 'q3',
    prompt: 'Which Power Word replaces "explain or say your thoughts clearly"?',
    options: ['articulate', 'whisper', 'repeat', 'agree'],
    answer: 'articulate',
    explanation: '"Articulate" means expressing ideas clearly and effectively.'
  },
  {
    id: 'q4',
    prompt: 'Which phrasing is naturally correct in English?',
    options: ['I agree with you', 'I am agree with you', 'I am agreeing you', 'Myself agree'],
    answer: 'I agree with you',
    explanation: '"Agree" is already an action verb, so we say "I agree" without "am".'
  }
];

export default function GrowthTracker({ setActiveTab, setStreak }) {
  const [growth, setGrowth] = useState(() => getGrowthData());
  const [activeSectionTab, setActiveSectionTab] = useState('vault'); // 'vault' | 'mistakes' | 'quiz'
  const [searchTerm, setSearchTerm] = useState('');
  const [checkInToast, setCheckInToast] = useState(null);

  // Add Custom Power Word Form
  const [newWordForm, setNewWordForm] = useState({ basic: '', upgrade: '', example: '' });

  // Mini-Quiz State
  const [quizIdx, setQuizIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [quizScore, setQuizScore] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);

  // AI Coach Insights State
  const [aiInsights, setAiInsights] = useState(null);
  const [isLoadingInsights, setIsLoadingInsights] = useState(false);

  // Calendar Date-Range Comparison (defaults to Yesterday vs Today)
  const formatDateKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const todayDefault = formatDateKey(new Date());
  const yesterdayDefault = formatDateKey(new Date(Date.now() - 24 * 60 * 60 * 1000));
  const [compareFrom, setCompareFrom] = useState(yesterdayDefault);
  const [compareTo, setCompareTo] = useState(todayDefault);

  useEffect(() => {
    setGrowth(getGrowthData());
  }, []);

  const masteredWordsCount = growth.powerWords.filter((w) => w.mastered).length;
  const fixedMistakesCount = growth.mistakes.filter((m) => m.mastered).length;
  const goalProgressPct = Math.min(100, Math.round((growth.checkedInDays / growth.goalDays) * 100));

  // Build EXACT Real Trajectory from actual dailyLogs (zero fake future bars!)
  const startDateObj = new Date((growth.startDate || new Date().toISOString().slice(0, 10)) + 'T00:00:00');
  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const msPerDay = 24 * 60 * 60 * 1000;
  const currentDayIndex = Math.max(1, Math.floor((new Date(todayStr + 'T00:00:00') - startDateObj) / msPerDay) + 1);

  const calcScoreForLogs = (sessions, words, mistakes) => {
    if (sessions === 0 && words === 0 && mistakes === 0) {
      return { clarity: 0, confidence: 0 };
    }
    const clarity = Math.min(100, 15 + sessions * 10 + mistakes * 12 + words * 6);
    const confidence = Math.min(100, 15 + sessions * 12 + words * 10 + mistakes * 8);
    return { clarity, confidence };
  };

  const trajectoryBuckets = (() => {
    const logs = growth.dailyLogs || {};

    if (growth.goalDays === 7) {
      return Array.from({ length: 7 }, (_, i) => {
        const dayNum = i + 1;
        const d = new Date(startDateObj.getTime() + i * msPerDay);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const entry = logs[key];
        const isFuture = dayNum > currentDayIndex;
        const scores = entry ? calcScoreForLogs(entry.sessions || 0, entry.wordsMastered || 0, entry.mistakesFixed || 0) : { clarity: 0, confidence: 0 };
        return {
          label: dayNum === currentDayIndex ? `Day ${dayNum} (Today)` : `Day ${dayNum}`,
          sessions: entry?.sessions || 0,
          isFuture,
          ...scores
        };
      });
    }

    if (growth.goalDays === 30) {
      // 4 exact weeks grouped from startDate
      return Array.from({ length: 4 }, (_, wkIdx) => {
        const wkStartDay = wkIdx * 7 + 1;
        const wkEndDay = wkIdx === 3 ? 30 : (wkIdx + 1) * 7;
        const isFuture = currentDayIndex < wkStartDay;
        let sessions = 0, words = 0, mistakes = 0;
        for (let dNum = wkStartDay; dNum <= wkEndDay; dNum++) {
          const d = new Date(startDateObj.getTime() + (dNum - 1) * msPerDay);
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          if (logs[key]) {
            sessions += logs[key].sessions || 0;
            words = Math.max(words, logs[key].wordsMastered || 0);
            mistakes = Math.max(mistakes, logs[key].mistakesFixed || 0);
          }
        }
        const isCurrentWeek = currentDayIndex >= wkStartDay && currentDayIndex <= wkEndDay;
        const scores = isFuture ? { clarity: 0, confidence: 0 } : calcScoreForLogs(sessions, words, mistakes);
        return {
          label: isCurrentWeek ? `Wk ${wkIdx + 1} (Now)` : `Wk ${wkIdx + 1}`,
          sessions,
          isFuture,
          ...scores
        };
      });
    }

    // Custom Calendar Date-Range Comparison (real dailyLogs for each selected date)
    const fromDate = new Date((compareFrom || yesterdayDefault) + 'T00:00:00');
    const toDate = new Date((compareTo || todayDefault) + 'T00:00:00');
    const startMs = Math.min(fromDate.getTime(), toDate.getTime());
    const endMs = Math.max(fromDate.getTime(), toDate.getTime());
    const dayCount = Math.min(14, Math.max(1, Math.round((endMs - startMs) / msPerDay) + 1));
    const todayEndMs = new Date(todayDefault + 'T00:00:00').getTime();

    return Array.from({ length: dayCount }, (_, idx) => {
      const d = new Date(startMs + idx * msPerDay);
      const key = formatDateKey(d);
      const isFuture = d.getTime() > todayEndMs;
      const dayLog = logs[key];
      const sessions = dayLog?.sessions || 0;
      const words = dayLog?.wordsMastered || 0;
      const mistakes = dayLog?.mistakesFixed || 0;
      const isToday = key === todayDefault;
      const isYesterday = key === yesterdayDefault;
      const shortDate = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const label = isToday ? `Today (${shortDate})` : isYesterday ? `Yesterday (${shortDate})` : shortDate;
      const scores = isFuture ? { clarity: 0, confidence: 0 } : calcScoreForLogs(sessions, words, mistakes);
      return {
        dateKey: key,
        label,
        sessions,
        words,
        mistakes,
        isFuture,
        ...scores
      };
    });
  })();

  const handleGoalChange = (days) => {
    const updated = setGoalHorizon(days);
    setGrowth(updated);
  };

  const handleDailyCheckIn = () => {
    const updated = completeDailyPractice();
    setGrowth(updated);
    if (setStreak) setStreak(updated.streak);
    setCheckInToast(
      updated.alreadyCheckedToday
        ? `Today's check-in is already logged! Streak: Day ${updated.streak}`
        : `Awesome consistency! Streak updated to Day ${updated.streak}!`
    );
    setTimeout(() => setCheckInToast(null), 3500);
  };

  const handleSpeakWord = (text) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-IN';
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
  };

  const handleAddWord = (e) => {
    e.preventDefault();
    if (!newWordForm.basic.trim() || !newWordForm.upgrade.trim()) return;
    const updated = addPowerWord(newWordForm);
    setGrowth(updated);
    setNewWordForm({ basic: '', upgrade: '', example: '' });
  };

  const handleAskAiCoach = async () => {
    setIsLoadingInsights(true);
    try {
      const res = await fetch(`${API_BASE}/api/growth/insights`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goalDays: growth.goalDays,
          streak: growth.streak,
          sessionsCompleted: growth.sessionsCompleted,
          masteredWordsCount,
          totalWordsCount: growth.powerWords.length,
          mistakesFixedCount: fixedMistakesCount,
          totalMistakesCount: growth.mistakes.length,
          recentNotes: growth.recentNotes,
          compareFrom,
          compareTo,
          selectedRangeLogs: trajectoryBuckets.map((b) => ({
            date: b.dateKey,
            label: b.label,
            sessions: b.sessions,
            clarity: b.clarity,
            confidence: b.confidence
          }))
        })
      });
      const text = await res.text();
      if (text) {
        setAiInsights(JSON.parse(text));
      }
    } catch (e) {
      setAiInsights({
        headline: `Great momentum on your ${growth.goalDays}-Day Goal!`,
        summary: `You have logged ${growth.sessionsCompleted} practice sessions and collected ${growth.powerWords.length} Power Words. Practice using one new word in your next friend or group chat!`,
        nextSteps: [
          'Click Hear Pronunciation on 2 Power Words and repeat them aloud.',
          'Mark 1 Mistake Radar card as mastered after speaking the corrected version.'
        ]
      });
    } finally {
      setIsLoadingInsights(false);
    }
  };

  const filteredWords = growth.powerWords.filter(
    (w) =>
      w.basic.toLowerCase().includes(searchTerm.toLowerCase()) ||
      w.upgrade.toLowerCase().includes(searchTerm.toLowerCase()) ||
      w.context.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const currentQuestion = QUIZ_QUESTIONS[quizIdx];

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      {/* Top Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => setActiveTab && setActiveTab('dashboard')}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-stone-200 text-stone-600 hover:text-stone-900 hover:bg-stone-100/70 text-xs font-semibold transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Overview</span>
        </button>

        <div className="flex items-center gap-2 bg-stone-100 p-1 rounded-xl border border-stone-200">
          {[7, 15, 30].map((days) => (
            <button
              key={days}
              onClick={() => handleGoalChange(days)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                growth.goalDays === days
                  ? 'bg-stone-900 text-white shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {days === 7 ? '1 Week (7d)' : days === 15 ? '15 Days' : '1 Month (30d)'}
            </button>
          ))}
        </div>
      </div>

      {/* Hero Banner & Daily Check-in */}
      <div className="rounded-3xl bg-white border border-stone-200/90 p-6 sm:p-7 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
            <Calendar className="w-3.5 h-3.5" />
            <span>Your {growth.goalDays}-Day Personal Communication Plan</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
            Personal Growth Tracker & Vocabulary Vault
          </h1>
          <p className="text-sm text-stone-500 leading-relaxed">
            Watch how smoothly your English, fluency, and group confidence grow across your {growth.goalDays}-day journey. Every tip caught in chats and study calls automatically appears here!
          </p>
        </div>

        <div className="shrink-0 space-y-2 text-left md:text-right">
          <button
            onClick={handleDailyCheckIn}
            className="w-full md:w-auto px-5 py-3 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
          >
            <Flame className="w-4 h-4 fill-amber-400 text-amber-400" />
            <span>Check In Today (Day {growth.streak})</span>
          </button>
          <p className="text-[11px] text-stone-500">
            Goal completion: <strong className="text-stone-900">{growth.checkedInDays} / {growth.goalDays} days ({goalProgressPct}%)</strong>
          </p>
        </div>
      </div>

      {checkInToast && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{checkInToast}</span>
        </div>
      )}

      {/* 4 KPI Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white border border-stone-200/90 shadow-xs space-y-1">
          <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-amber-500" /> Practice Streak
          </span>
          <div className="text-2xl font-black text-stone-900">Day {growth.streak}</div>
          <p className="text-[11px] text-stone-500">{growth.sessionsCompleted} total practice sessions</p>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-stone-200/90 shadow-xs space-y-1">
          <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-indigo-600" /> Power Words
          </span>
          <div className="text-2xl font-black text-stone-900">
            {masteredWordsCount} <span className="text-sm font-medium text-stone-400">/ {growth.powerWords.length}</span>
          </div>
          <p className="text-[11px] text-stone-500">Mastered in your vocabulary bank</p>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-stone-200/90 shadow-xs space-y-1">
          <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-500" /> Mistake Radar
          </span>
          <div className="text-2xl font-black text-stone-900">
            {fixedMistakesCount} <span className="text-sm font-medium text-stone-400">/ {growth.mistakes.length}</span>
          </div>
          <p className="text-[11px] text-stone-500">Grammar & phrasing slips polished</p>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-stone-200/90 shadow-xs space-y-1">
          <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600" /> Confidence Gain
          </span>
          <div className="text-2xl font-black text-emerald-700">
            +{Math.min(100, growth.sessionsCompleted * 6 + masteredWordsCount * 5 + fixedMistakesCount * 6)}%
          </div>
          <p className="text-[11px] text-stone-500">Earned across {growth.sessionsCompleted} session(s)</p>
        </div>
      </div>

      {/* Visual Communication Trajectory Chart + AI Coach Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Trajectory Chart (7 cols) */}
        <div className="lg:col-span-7 p-6 rounded-3xl bg-white border border-stone-200/90 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                <LineChart className="w-4 h-4 text-stone-700" />
                <span>Progress Comparison</span>
              </h3>
              <p className="text-xs text-stone-400 mt-0.5">Select any dates to compare real daily clarity &amp; confidence</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-[11px]">
                <input
                  type="date"
                  value={compareFrom}
                  max={todayDefault}
                  onChange={(e) => setCompareFrom(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-stone-200 text-stone-700 bg-stone-50 text-[11px] font-medium focus:outline-none focus:ring-1 focus:ring-stone-400"
                  title="Start date"
                />
                <span className="text-stone-400">to</span>
                <input
                  type="date"
                  value={compareTo}
                  max={todayDefault}
                  onChange={(e) => setCompareTo(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-stone-200 text-stone-700 bg-stone-50 text-[11px] font-medium focus:outline-none focus:ring-1 focus:ring-stone-400"
                  title="End date"
                />
              </div>
              <div className="flex items-center gap-3 text-[11px] font-medium">
                <span className="flex items-center gap-1.5 text-stone-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-stone-900" /> Clarity
                </span>
                <span className="flex items-center gap-1.5 text-emerald-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Confidence
                </span>
              </div>
            </div>
          </div>

          <div className="pt-4 pb-2 flex items-end justify-between gap-2 sm:gap-4 h-48 border-b border-stone-100">
            {trajectoryBuckets.map((b) => (
              <div key={b.label} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                <div className="flex items-end gap-1 w-full justify-center h-36">
                  {b.isFuture ? (
                    <div
                      className="w-6 sm:w-8 h-6 rounded-t-lg border border-dashed border-stone-200 bg-stone-50/50 flex items-center justify-center text-[9px] text-stone-400"
                      title="Upcoming day — practice to unlock!"
                    >
                      —
                    </div>
                  ) : b.clarity === 0 && b.confidence === 0 ? (
                    <div
                      className="w-6 sm:w-8 h-3 rounded-t-lg bg-stone-200"
                      title="0 sessions yet today — start a conversation to see growth!"
                    />
                  ) : (
                    <>
                      <div
                        style={{ height: `${b.clarity}%` }}
                        className="w-3 sm:w-4 bg-stone-900 rounded-t-lg transition-all duration-500"
                        title={`Clarity: ${b.clarity}% (${b.sessions} session(s))`}
                      />
                      <div
                        style={{ height: `${b.confidence}%` }}
                        className="w-3 sm:w-4 bg-emerald-500 rounded-t-lg transition-all duration-500"
                        title={`Confidence: ${b.confidence}% (${b.sessions} session(s))`}
                      />
                    </>
                  )}
                </div>
                <span className="text-[10px] sm:text-[11px] font-semibold text-stone-500 text-center">{b.label}</span>
              </div>
            ))}
          </div>

          <div className="text-[11px] text-stone-500 flex items-center justify-between">
            <span>
              Modules Practiced: Friend ({growth.moduleCounts?.friend || 0}) • Study Mentor ({growth.moduleCounts?.examiner || 0}) • Social Group ({growth.moduleCounts?.social || 0})
            </span>
          </div>
        </div>

        {/* AI Growth Coach Card (5 cols) */}
        <div className="lg:col-span-5 p-6 rounded-3xl bg-white border border-stone-200/90 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full border border-indigo-100">
                <Sparkles className="w-3.5 h-3.5" /> AI Growth Coach
              </span>
              <button
                onClick={handleAskAiCoach}
                disabled={isLoadingInsights}
                className="text-xs font-semibold text-stone-700 hover:text-stone-900 flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingInsights ? 'animate-spin' : ''}`} />
                <span>{aiInsights ? 'Refresh' : 'Analyze My Progress'}</span>
              </button>
            </div>

            {aiInsights ? (
              <div className="space-y-2.5">
                <h4 className="text-sm font-bold text-stone-900">{aiInsights.headline}</h4>
                <p className="text-xs text-stone-600 leading-relaxed">{aiInsights.summary}</p>
                <div className="space-y-1.5 pt-1">
                  {aiInsights.nextSteps?.map((step, i) => (
                    <div key={i} className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/70 text-xs text-stone-700 flex items-start gap-2">
                      <ArrowRight className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{step}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="py-4 space-y-3">
                <h4 className="text-sm font-bold text-stone-900">Get Personalized Feedback</h4>
                <p className="text-xs text-stone-500 leading-relaxed">
                  Click the button below and Gemini will inspect your streak, mastered words, and Mistake Radar to give you 2 simple focus steps for today!
                </p>
                <button
                  onClick={handleAskAiCoach}
                  disabled={isLoadingInsights}
                  className="w-full py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>{isLoadingInsights ? 'Analyzing progress...' : 'Generate My Coach Report'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Workspace Tabs: Power Words Vault | Mistake Radar | Playful Word Quiz */}
      <div className="bg-white border border-stone-200/90 rounded-3xl p-6 shadow-xs space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setActiveSectionTab('vault')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                activeSectionTab === 'vault'
                  ? 'bg-stone-900 text-white shadow-xs'
                  : 'bg-stone-100 text-stone-600 hover:text-stone-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Power Words Vault ({growth.powerWords.length})</span>
            </button>

            <button
              onClick={() => setActiveSectionTab('mistakes')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                activeSectionTab === 'mistakes'
                  ? 'bg-stone-900 text-white shadow-xs'
                  : 'bg-stone-100 text-stone-600 hover:text-stone-900'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Mistake Radar ({growth.mistakes.length})</span>
            </button>

            <button
              onClick={() => setActiveSectionTab('quiz')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                activeSectionTab === 'quiz'
                  ? 'bg-stone-900 text-white shadow-xs'
                  : 'bg-stone-100 text-stone-600 hover:text-stone-900'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Playful Upgrade Quiz</span>
            </button>
          </div>

          {activeSectionTab === 'vault' && (
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search words (e.g. leverage)..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-stone-200 text-xs focus:outline-none focus:border-stone-500"
              />
            </div>
          )}
        </div>

        {/* TAB 1: POWER WORDS VOCABULARY VAULT */}
        {activeSectionTab === 'vault' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredWords.map((w) => (
                <div
                  key={w.id}
                  className={`p-5 rounded-2xl border transition space-y-3 ${
                    w.mastered
                      ? 'bg-emerald-50/40 border-emerald-200'
                      : 'bg-[#FDFBF7] border-stone-200/90 hover:border-stone-400'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs line-through text-stone-400">{w.basic}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-stone-400" />
                        <span className="text-base font-bold text-stone-900">{w.upgrade}</span>
                        {w.phonetic && (
                          <span className="text-[11px] text-stone-400 italic">{w.phonetic}</span>
                        )}
                      </div>
                      <span className="inline-block mt-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                        {w.context}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleSpeakWord(`${w.upgrade}. ${w.example}`)}
                        className="p-2 rounded-xl bg-white border border-stone-200 hover:border-stone-400 text-stone-700 cursor-pointer"
                        title="Listen to pronunciation"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setGrowth(toggleWordMastered(w.id))}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                          w.mastered
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-stone-200 text-stone-600 hover:border-emerald-500 hover:text-emerald-700'
                        }`}
                      >
                        {w.mastered ? 'Mastered ✓' : 'Mark Mastered'}
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-stone-600 bg-white p-3 rounded-xl border border-stone-200/70 leading-relaxed">
                    {w.example}
                  </p>
                </div>
              ))}
            </div>

            {/* Add Custom Word Bar */}
            <form onSubmit={handleAddWord} className="p-4 rounded-2xl bg-stone-50 border border-stone-200/90 space-y-3">
              <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-emerald-600" /> Save Your Own Power Word
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={newWordForm.basic}
                  onChange={(e) => setNewWordForm({ ...newWordForm, basic: e.target.value })}
                  placeholder="Simple word (e.g. profit)"
                  className="px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs focus:outline-none focus:border-stone-500"
                />
                <input
                  type="text"
                  value={newWordForm.upgrade}
                  onChange={(e) => setNewWordForm({ ...newWordForm, upgrade: e.target.value })}
                  placeholder="Better Power Word (e.g. leverage)"
                  className="px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs focus:outline-none focus:border-stone-500"
                />
                <button
                  type="submit"
                  disabled={!newWordForm.basic.trim() || !newWordForm.upgrade.trim()}
                  className="py-2 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
                >
                  + Add to Vault
                </button>
              </div>
              <input
                type="text"
                value={newWordForm.example}
                onChange={(e) => setNewWordForm({ ...newWordForm, example: e.target.value })}
                placeholder="Optional example sentence..."
                className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs focus:outline-none focus:border-stone-500"
              />
            </form>
          </div>
        )}

        {/* TAB 2: MISTAKE RADAR */}
        {activeSectionTab === 'mistakes' && (
          <div className="space-y-3">
            {growth.mistakes.map((m) => (
              <div
                key={m.id}
                className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  m.mastered ? 'bg-emerald-50/40 border-emerald-200' : 'bg-[#FDFBF7] border-stone-200'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <span className="line-through text-rose-500 font-medium">{m.wrong}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-stone-400" />
                    <span className="font-bold text-emerald-800 bg-emerald-100/70 px-2.5 py-0.5 rounded-lg">
                      {m.correct}
                    </span>
                  </div>
                  <p className="text-xs text-stone-600">{m.reason}</p>
                  <span className="inline-block text-[10px] text-stone-400">
                    Caught via {m.source} • {m.date}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleSpeakWord(m.correct)}
                    className="p-2 rounded-xl bg-white border border-stone-200 hover:border-stone-400 text-stone-700 cursor-pointer"
                    title="Hear natural phrasing"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setGrowth(toggleMistakeMastered(m.id))}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      m.mastered
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-white border-stone-200 text-stone-600 hover:border-emerald-500 hover:text-emerald-700'
                    }`}
                  >
                    {m.mastered ? 'Fixed ✓' : 'Mark Fixed'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB 3: PLAYFUL ENGLISH UPGRADE MINI-QUIZ */}
        {activeSectionTab === 'quiz' && (
          <div className="max-w-xl mx-auto py-2">
            {quizFinished ? (
              <div className="p-6 rounded-2xl bg-emerald-50/50 border border-emerald-200 text-center space-y-4">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Award className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="text-lg font-bold text-stone-900">Challenge Complete! 🎉</h4>
                  <p className="text-xs text-stone-600 mt-1">
                    You scored <strong>{quizScore} / {QUIZ_QUESTIONS.length}</strong> on English upgrades!
                  </p>
                </div>
                <button
                  onClick={() => {
                    setQuizIdx(0);
                    setSelectedOption(null);
                    setQuizScore(0);
                    setQuizFinished(false);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-stone-900 text-white text-xs font-bold hover:bg-stone-800 cursor-pointer"
                >
                  Play Again
                </button>
              </div>
            ) : (
              <div className="p-6 rounded-2xl bg-[#FDFBF7] border border-stone-200 space-y-4">
                <div className="flex items-center justify-between text-xs text-stone-500 font-semibold">
                  <span>Question {quizIdx + 1} of {QUIZ_QUESTIONS.length}</span>
                  <span>Score: {quizScore}</span>
                </div>
                <h4 className="text-sm sm:text-base font-bold text-stone-900 leading-snug">
                  {currentQuestion.prompt}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {currentQuestion.options.map((opt) => {
                    const isPicked = selectedOption === opt;
                    const isRight = opt === currentQuestion.answer;
                    let btnStyle = 'bg-white border-stone-200 text-stone-700 hover:border-stone-400';
                    if (selectedOption) {
                      if (isRight) btnStyle = 'bg-emerald-600 border-emerald-600 text-white';
                      else if (isPicked) btnStyle = 'bg-rose-500 border-rose-500 text-white';
                      else btnStyle = 'bg-white border-stone-200 text-stone-400 opacity-60';
                    }
                    return (
                      <button
                        key={opt}
                        disabled={!!selectedOption}
                        onClick={() => {
                          setSelectedOption(opt);
                          if (opt === currentQuestion.answer) setQuizScore((s) => s + 1);
                        }}
                        className={`p-3 rounded-xl border text-xs font-semibold text-left transition cursor-pointer ${btnStyle}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {selectedOption && (
                  <div className="space-y-3 pt-1">
                    <p className="text-xs text-stone-700 bg-white p-3 rounded-xl border border-stone-200">
                      💡 {currentQuestion.explanation}
                    </p>
                    <button
                      onClick={() => {
                        if (quizIdx + 1 < QUIZ_QUESTIONS.length) {
                          setQuizIdx((i) => i + 1);
                          setSelectedOption(null);
                        } else {
                          setQuizFinished(true);
                        }
                      }}
                      className="w-full py-2.5 rounded-xl bg-stone-900 text-white text-xs font-bold hover:bg-stone-800 cursor-pointer"
                    >
                      {quizIdx + 1 < QUIZ_QUESTIONS.length ? 'Next Question →' : 'See Final Score'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
