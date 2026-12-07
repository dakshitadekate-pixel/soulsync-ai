/**
 * SoulSync AI — Exact Real Cross-Module Growth, Mistake Radar & Power Words Store
 * Tracks genuine daily sessions, mastered words, and fixed mistakes by calendar date (YYYY-MM-DD).
 */

const STORAGE_KEY = 'soulsync_growth_v2';

function getTodayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const POWER_WORD_BANK = [
  // Set 1
  { id: 'pw-1', basic: 'profit / benefit', upgrade: 'leverage', phonetic: '/ˈlev.ər.ɪdʒ/', context: 'Presentations & College Projects', example: 'Instead of "we will profit from AI tools", say "we can leverage AI tools to study smarter."' },
  { id: 'pw-2', basic: 'say clearly', upgrade: 'articulate', phonetic: '/ɑːrˈtɪk.jə.lət/', context: 'Daily Speaking & Vivas', example: 'Instead of "I cannot tell people what I feel", say "I am learning to articulate my thoughts calmly."' },
  { id: 'pw-3', basic: 'very nervous', upgrade: 'apprehensive', phonetic: '/ˌæp.rɪˈhen.sɪv/', context: 'Expressing Emotions', example: 'Instead of "I feel scared before viva", say "I felt a bit apprehensive initially, then calmed down."' },
  { id: 'pw-4', basic: 'help / make easier', upgrade: 'facilitate', phonetic: '/fəˈsɪl.ɪ.teɪt/', context: 'Group Discussions & Teamwork', example: 'Instead of "this app helps group talks", say "this platform facilitates confident group discussions."' },
  { id: 'pw-5', basic: 'understand deeply', upgrade: 'comprehend', phonetic: '/ˌkɒm.prɪˈhend/', context: 'Academic Concepts', example: 'Instead of "now I fully understand pointers", say "now I clearly comprehend how pointers work."' },
  { id: 'pw-6', basic: 'join in / take part', upgrade: 'contribute', phonetic: '/kənˈtrɪb.juːt/', context: 'College Discussions & Teamwork', example: 'Instead of "I want to talk in my club", say "I want to actively contribute ideas in my team."' },
  // Set 2
  { id: 'pw-7', basic: 'make better', upgrade: 'enhance', phonetic: '/ɪnˈhæns/', context: 'Projects & Interviews', example: 'Instead of "we want to make the UI better", say "we want to enhance the user experience."' },
  { id: 'pw-8', basic: 'work together', upgrade: 'collaborate', phonetic: '/kəˈlæb.ə.reɪt/', context: 'Teamwork & Hackathons', example: 'Instead of "we worked together on this", say "our team collaborated effectively to build this."' },
  { id: 'pw-9', basic: 'show / prove', upgrade: 'demonstrate', phonetic: '/ˈdem.ən.streɪt/', context: 'Vivas & Demos', example: 'Instead of "I will show how it works", say "I will demonstrate how the system handles requests."' },
  { id: 'pw-10', basic: 'fix / solve', upgrade: 'resolve', phonetic: '/rɪˈzɒlv/', context: 'Debugging & Problem Solving', example: 'Instead of "I fixed the bug", say "I resolved the root cause of the latency issue."' },
  { id: 'pw-11', basic: 'very important', upgrade: 'crucial', phonetic: '/ˈkruː.ʃəl/', context: 'Presentations & Essays', example: 'Instead of "testing is very important", say "automated testing is crucial for reliability."' },
  { id: 'pw-12', basic: 'start / begin', upgrade: 'initiate', phonetic: '/ɪˈnɪʃ.i.eɪt/', context: 'Leadership & Group Talks', example: 'Instead of "I started the discussion", say "I initiated the discussion on system architecture."' },
  // Set 3
  { id: 'pw-13', basic: 'check / look closely', upgrade: 'analyze', phonetic: '/ˈæn.ə.laɪz/', context: 'Data & Research', example: 'Instead of "let us check the results", say "let us analyze the performance metrics."' },
  { id: 'pw-14', basic: 'make sure', upgrade: 'ensure', phonetic: '/ɪnˈʃʊər/', context: 'Professional Communication', example: 'Instead of "make sure it is saved", say "ensure that the data is persisted properly."' },
  { id: 'pw-15', basic: 'use / put to work', upgrade: 'implement', phonetic: '/ˈɪm.plɪ.ment/', context: 'Engineering & Coding', example: 'Instead of "we used a new algorithm", say "we implemented a faster caching algorithm."' },
  { id: 'pw-16', basic: 'give / provide', upgrade: 'deliver', phonetic: '/dɪˈlɪv.ər/', context: 'Deadlines & Goals', example: 'Instead of "we gave the project on time", say "we delivered the final build ahead of schedule."' },
  { id: 'pw-17', basic: 'change / adjust', upgrade: 'adapt', phonetic: '/əˈdæpt/', context: 'Interviews & Growth', example: 'Instead of "I can change to new tools", say "I can quickly adapt to new frameworks."' },
  { id: 'pw-18', basic: 'explain clearly', upgrade: 'clarify', phonetic: '/ˈklær.ɪ.faɪ/', context: 'Vivas & Q&A', example: 'Instead of "let me explain again", say "let me clarify that point with an example."' },
  // Set 4
  { id: 'pw-19', basic: 'find out', upgrade: 'identify', phonetic: '/aɪˈden.tɪ.faɪ/', context: 'Troubleshooting', example: 'Instead of "we found the error", say "we identified the bottleneck in the API."' },
  { id: 'pw-20', basic: 'make faster/better', upgrade: 'optimize', phonetic: '/ˈɒp.tɪ.maɪz/', context: 'Performance & Code', example: 'Instead of "we made the query faster", say "we optimized the database query."' },
  { id: 'pw-21', basic: 'keep / continue', upgrade: 'sustain', phonetic: '/səˈsteɪn/', context: 'Habits & Growth', example: 'Instead of "keep this habit going", say "sustain this daily speaking momentum."' },
  { id: 'pw-22', basic: 'handle / deal with', upgrade: 'navigate', phonetic: '/ˈnæv.ɪ.ɡeɪt/', context: 'Challenges & Interviews', example: 'Instead of "I handled a tough question", say "I navigated a challenging viva question."' },
  { id: 'pw-23', basic: 'build / create', upgrade: 'establish', phonetic: '/ɪˈstæb.lɪʃ/', context: 'Leadership & Projects', example: 'Instead of "we created a clear plan", say "we established a clear roadmap for the sprint."' },
  { id: 'pw-24', basic: 'sum up', upgrade: 'summarize', phonetic: '/ˈsʌm.ə.raɪz/', context: 'Presentations & Reviews', example: 'Instead of "to end my talk", say "to summarize my key takeaways..."' },
  // Set 5
  { id: 'pw-25', basic: 'focus on first', upgrade: 'prioritize', phonetic: '/praɪˈɒr.ɪ.taɪz/', context: 'Time Management', example: 'Instead of "do the main task first", say "prioritize high-impact tasks first."' },
  { id: 'pw-26', basic: 'check quality', upgrade: 'evaluate', phonetic: '/ɪˈvæl.ju.eɪt/', context: 'Reviews & Decisions', example: 'Instead of "we checked both options", say "we evaluated both architectures carefully."' },
  { id: 'pw-27', basic: 'connect / combine', upgrade: 'integrate', phonetic: '/ˈɪn.tɪ.ɡreɪt/', context: 'Software & Systems', example: 'Instead of "we connected the API", say "we integrated the real-time speech API."' },
  { id: 'pw-28', basic: 'get past / beat', upgrade: 'overcome', phonetic: '/ˌəʊ.vəˈkʌm/', context: 'Confidence & Mindset', example: 'Instead of "I beat my stage fear", say "I overcame my hesitation through daily practice."' },
  { id: 'pw-29', basic: 'show clearly', upgrade: 'highlight', phonetic: '/ˈhaɪ.laɪt/', context: 'Resumes & Vivas', example: 'Instead of "I want to show my project", say "I want to highlight the impact of my project."' },
  { id: 'pw-30', basic: 'make stronger', upgrade: 'reinforce', phonetic: '/ˌriː.ɪnˈfɔːs/', context: 'Learning & Arguments', example: 'Instead of "practice makes it stick", say "daily speaking reinforces my vocabulary."' }
];

function getDailyPowerWords(todayKey = getTodayKey()) {
  const dayNumber = Math.floor(new Date(todayKey + 'T00:00:00').getTime() / 86400000);
  const totalSets = Math.floor(POWER_WORD_BANK.length / 6);
  const setIndex = ((dayNumber % totalSets) + totalSets) % totalSets;
  return POWER_WORD_BANK.slice(setIndex * 6, setIndex * 6 + 6).map((w) => ({ ...w, mastered: false }));
}

const DEFAULT_POWER_WORDS = getDailyPowerWords();

const DEFAULT_MISTAKES = [
  {
    id: 'ms-1',
    wrong: 'I am agree with your point',
    correct: 'I agree with your point',
    reason: '"Agree" is already a verb, so never add "am" before it.',
    source: 'Grammar Reference',
    mastered: false,
    date: new Date().toLocaleDateString()
  },
  {
    id: 'ms-2',
    wrong: "She didn't knew the answer",
    correct: "She didn't know the answer",
    reason: 'Always use the base verb (know, go, come) after "did" or "didn\'t".',
    source: 'Grammar Reference',
    mastered: false,
    date: new Date().toLocaleDateString()
  },
  {
    id: 'ms-3',
    wrong: 'One of my friend told to me',
    correct: 'One of my friends told me',
    reason: 'Use plural after "one of my" ("friends") and omit "to" after "told".',
    source: 'Grammar Reference',
    mastered: false,
    date: new Date().toLocaleDateString()
  }
];

function buildInitialData() {
  const todayKey = getTodayKey();
  return {
    startDate: todayKey,
    goalDays: 15, // 7 (1 week) | 15 | 30 (1 month)
    streak: 1,
    lastCheckInDate: new Date().toDateString(),
    checkedInDays: 1,
    sessionsCompleted: 0,
    moduleCounts: {
      friend: 0,
      examiner: 0,
      social: 0
    },
    dailyLogs: {
      [todayKey]: { sessions: 0, friend: 0, examiner: 0, social: 0, wordsMastered: 0, mistakesFixed: 0 }
    },
    powerWords: DEFAULT_POWER_WORDS,
    mistakes: DEFAULT_MISTAKES,
    quizBestScore: 0,
    recentNotes: []
  };
}

export function getGrowthData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = buildInitialData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw);
    const todayKey = getTodayKey();
    let powerWords = parsed.powerWords;
    let powerWordsDate = parsed.powerWordsDate;

    if (powerWordsDate !== todayKey) {
      const customWords = Array.isArray(powerWords)
        ? powerWords.filter((w) => !String(w.id).startsWith('pw-'))
        : [];
      powerWords = [...getDailyPowerWords(todayKey), ...customWords];
      powerWordsDate = todayKey;
      const updated = {
        ...buildInitialData(),
        ...parsed,
        powerWords,
        powerWordsDate,
        moduleCounts: { friend: 0, examiner: 0, social: 0, ...(parsed.moduleCounts || {}) },
        dailyLogs: parsed.dailyLogs || {}
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      return updated;
    }

    return {
      ...buildInitialData(),
      ...parsed,
      moduleCounts: { friend: 0, examiner: 0, social: 0, ...(parsed.moduleCounts || {}) },
      dailyLogs: parsed.dailyLogs || {}
    };
  } catch (e) {
    return buildInitialData();
  }
}

export function saveGrowthData(nextData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextData));
  } catch (e) { }
  return nextData;
}

export function resetGrowthData() {
  const fresh = buildInitialData();
  return saveGrowthData(fresh);
}

export function setGoalHorizon(days) {
  const data = getGrowthData();
  return saveGrowthData({ ...data, goalDays: days });
}

export function completeDailyPractice() {
  const data = getGrowthData();
  const today = new Date().toDateString();
  const alreadyCheckedToday = data.lastCheckInDate === today && data.checkedInDays >= data.streak;
  const nextStreak = data.lastCheckInDate !== today ? data.streak + 1 : data.streak;
  const nextDays = Math.min(data.goalDays, (data.checkedInDays || 1) + (data.lastCheckInDate !== today ? 1 : 0));

  return saveGrowthData({
    ...data,
    streak: nextStreak,
    checkedInDays: nextDays || 1,
    lastCheckInDate: today,
    alreadyCheckedToday
  });
}

export function logPracticeSession(moduleKey, noteSummary = '') {
  const data = getGrowthData();
  const todayKey = getTodayKey();
  const todayLog = data.dailyLogs[todayKey] || {
    sessions: 0, friend: 0, examiner: 0, social: 0, wordsMastered: 0, mistakesFixed: 0
  };

  const nextTodayLog = {
    ...todayLog,
    sessions: (todayLog.sessions || 0) + 1,
    [moduleKey]: (todayLog[moduleKey] || 0) + 1
  };

  const nextCounts = {
    ...data.moduleCounts,
    [moduleKey]: (data.moduleCounts?.[moduleKey] || 0) + 1
  };

  const nextNotes = noteSummary
    ? [noteSummary, ...(data.recentNotes || [])].slice(0, 8)
    : data.recentNotes;

  const todayStr = new Date().toDateString();
  const isNewDay = data.lastCheckInDate !== todayStr;
  const nextStreak = isNewDay ? (data.streak || 0) + 1 : (data.streak || 1);
  const nextCheckedInDays = Math.min(data.goalDays || 15, (data.checkedInDays || 1) + (isNewDay ? 1 : 0));

  return saveGrowthData({
    ...data,
    streak: nextStreak,
    checkedInDays: nextCheckedInDays,
    lastCheckInDate: todayStr,
    sessionsCompleted: (data.sessionsCompleted || 0) + 1,
    moduleCounts: nextCounts,
    dailyLogs: {
      ...data.dailyLogs,
      [todayKey]: nextTodayLog
    },
    recentNotes: nextNotes
  });
}

export function logMistakeTip(tip) {
  if (!tip?.original || !tip?.suggestion) return getGrowthData();
  const data = getGrowthData();
  const exists = data.mistakes.some(
    (m) => m.wrong.toLowerCase() === tip.original.trim().toLowerCase()
  );
  if (exists) return data;

  const newMistake = {
    id: `ms-${Date.now()}`,
    wrong: tip.original.trim(),
    correct: tip.suggestion.trim(),
    reason: tip.reason || 'Natural conversational phrasing',
    source: 'Live Call Coach',
    mastered: false,
    date: new Date().toLocaleDateString()
  };

  return saveGrowthData({
    ...data,
    mistakes: [newMistake, ...data.mistakes]
  });
}

export function addPowerWord({ basic, upgrade, context, example }) {
  if (!basic?.trim() || !upgrade?.trim()) return getGrowthData();
  const data = getGrowthData();
  const newWord = {
    id: `pw-${Date.now()}`,
    basic: basic.trim(),
    upgrade: upgrade.trim(),
    phonetic: '',
    context: context?.trim() || 'Personal Vault',
    example: example?.trim() || `Try using "${upgrade.trim()}" instead of "${basic.trim()}" in conversation.`,
    mastered: false
  };
  return saveGrowthData({
    ...data,
    powerWords: [newWord, ...data.powerWords]
  });
}

export function toggleWordMastered(wordId) {
  const data = getGrowthData();
  const powerWords = data.powerWords.map((w) =>
    w.id === wordId ? { ...w, mastered: !w.mastered } : w
  );
  const todayKey = getTodayKey();
  const todayLog = data.dailyLogs[todayKey] || { sessions: 0, friend: 0, examiner: 0, social: 0 };
  const masteredNow = powerWords.filter((w) => w.mastered).length;

  return saveGrowthData({
    ...data,
    powerWords,
    dailyLogs: {
      ...data.dailyLogs,
      [todayKey]: { ...todayLog, wordsMastered: masteredNow }
    }
  });
}

export function toggleMistakeMastered(mistakeId) {
  const data = getGrowthData();
  const mistakes = data.mistakes.map((m) =>
    m.id === mistakeId ? { ...m, mastered: !m.mastered } : m
  );
  const todayKey = getTodayKey();
  const todayLog = data.dailyLogs[todayKey] || { sessions: 0, friend: 0, examiner: 0, social: 0 };
  const fixedNow = mistakes.filter((m) => m.mastered).length;

  return saveGrowthData({
    ...data,
    mistakes,
    dailyLogs: {
      ...data.dailyLogs,
      [todayKey]: { ...todayLog, mistakesFixed: fixedNow }
    }
  });
}
