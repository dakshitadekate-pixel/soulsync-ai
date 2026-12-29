import React, { useState, useEffect, useRef, useCallback } from 'react';
import { pitchShiftToMaleWav } from '../utils/audioPitch';

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:5000';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  Sparkles,
  Volume2,
  Radio,
  UserCheck,
  Send,
  ArrowLeft,
  Maximize2,
  Minimize2,
  Lightbulb,
} from 'lucide-react';
import { TalkingAvatarView } from '@interviewflowai/talking-avatar/react';
import { AVATARS } from '@interviewflowai/talking-avatar';
import { getConversationalReply, checkGentleGrammarTip } from '../utils/friendAI';
import { logMistakeTip, logPracticeSession } from '../utils/growthTracker';

const LANGUAGES = [
  {
    id: 'en',
    label: 'English',
    greeting: 'Hello Dakshita! It is so lovely to see you on video today. How was your day?',
    voiceLang: 'en-IN',
    ttsLang: 'en'
  },
];

// Helper to clean emojis, roleplay asterisks, and spoken symbols so TTS sounds 100% human
function cleanSpeechText(text) {
  if (!text) return '';
  return text
    .replace(/[\u{1F300}-\u{1F9FF}\u{1FA00}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B50}\u{200D}\u{FE0F}]/gu, '')
    .replace(/\*[^*]*\*/g, '')
    .replace(/\b(heart hug|red heart|sparkling heart|hugs|giggles)\b/gi, '')
    .replace(/^["']|["']$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// 🛡️ Acoustic Echo Shield: Detects if microphone picked up Maya's own voice from computer speakers
function isEchoOfAi(text, lastAiText, isSpeaking, speechEndTime) {
  // Acoustic echo is physically ONLY possible while Maya is actively playing audio
  // or within ~400ms of audio finishing (due to room reverberation).
  // Once Maya has stopped speaking, Dakshita's voice must NEVER be rejected!
  if (!isSpeaking && Date.now() - speechEndTime > 400) return false;
  if (!text || !lastAiText) return false;
  const t = text.trim().toLowerCase().replace(/[.,!?;:"]/g, '');
  const a = lastAiText.trim().toLowerCase().replace(/[.,!?;:"]/g, '');
  if (t === a) return true;
  if (t.length > 5 && a.includes(t)) return true;
  if (a.length > 5 && t.includes(a)) return true;
  const wordsT = t.split(/\s+/).filter((w) => w.length > 2);
  if (wordsT.length >= 2) {
    const matched = wordsT.filter((w) => a.includes(w));
    if (matched.length / wordsT.length >= 0.7) return true;
  }
  return false;
}

// 🛡️ Noise & Whisper Shield: Rejects mic clicks, breaths, fan rumble, and 1-letter noise artifacts
function isValidUserSpeech(text) {
  if (!text) return false;
  const t = text.trim().toLowerCase();
  // Allow all Indian languages (Devanagari script: Hindi, Marathi)
  if (/[\u0900-\u097F]/.test(t)) {
    return t.length >= 2;
  }
  const shortValid = ['hi', 'hey', 'yes', 'no', 'ok', 'okay', 'bye', 'kya', 'ho', 'haan', 'nahi', 'sure', 'yep', 'nope'];
  if (shortValid.includes(t)) return true;
  if (t.length < 3) return false;
  if (/^(um|uh|eh|ah|shh|hmm|hm|m|a|the)$/i.test(t)) return false;
  return true;
}

// 100% Stable Memoized 3D Avatar (Immune to parent re-renders, typing, & timers — ZERO FLICKERING)
const MemoizedAvatarView = React.memo(
  function MemoizedAvatarView({ avatarUrl, avatarRef }) {
    return (
      <TalkingAvatarView
        ref={avatarRef}
        avatarUrl={avatarUrl}
        modelUrl="/viseme-model.bin"
        status="listening"
        className="w-full h-full"
      />
    );
  },
  (prev, next) => prev.avatarUrl === next.avatarUrl
);

export default function FriendChat({ onBack }) {
  const [hasJoinedCall, setHasJoinedCall] = useState(false);
  const [isMicOn, setIsMicOn] = useState(true);
  const [isVideoOn, setIsVideoOn] = useState(true);
  const [currentLang, setCurrentLang] = useState('en');
  const [avatarGender, setAvatarGender] = useState('female'); // 'female' (Maya) | 'male' (Alex)
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [aiEmotion, setAiEmotion] = useState('neutral'); // 'laughing' | 'curious' | 'empathy' | 'happy' | 'neutral'
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [userTranscriptPreview, setUserTranscriptPreview] = useState('');
  const [inputText, setInputText] = useState('');
  const [userCaption, setUserCaption] = useState('');
  const [aiCaption, setAiCaption] = useState('Connecting to safe session...');
  const [activeCorrection, setActiveCorrection] = useState(null);
  const [activePowerWord, setActivePowerWord] = useState(null);
  const [showCaptions, setShowCaptions] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [callDuration, setCallDuration] = useState(0);

  const avatarRef = useRef(null);
  const userVideoRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const recognitionRef = useRef(null);
  const animFrameRef = useRef(null);
  const speechTimerRef = useRef(null);
  const activeAudioRef = useRef(null);
  const speakStartTimeRef = useRef(performance.now());
  const activeRequestIdRef = useRef(0);
  const activeControllerRef = useRef(null);

  // Echo Shield & Timing Refs
  const lastAiSpeechRef = useRef('');
  const lastAiSpeechEndTimeRef = useRef(0);
  const lastSentMessageRef = useRef('');
  const isMicOnRef = useRef(true);
  const hasJoinedCallRef = useRef(false);
  const accumulatedSpeechRef = useRef('');
  const startListeningRef = useRef(null);
  const restartTimerRef = useRef(null);
  const lastSpeechTimeRef = useRef(Date.now());

  // Animation & Expression Refs
  const aiEmotionRef = useRef('neutral');
  const isAiSpeakingRef = useRef(false);
  const isUserSpeakingRef = useRef(false);
  const isAiThinkingRef = useRef(false);
  const avatarGenderRef = useRef('female');
  const avatarNameRef = useRef('Maya');
  const handleSendMessageRef = useRef(null);
  const headBoneRef = useRef(null);
  const neckBoneRef = useRef(null);

  const langConfig = LANGUAGES.find((l) => l.id === currentLang) || LANGUAGES[0];
  const avatarName = avatarGender === 'female' ? 'Maya' : 'Alex';

  useEffect(() => { aiEmotionRef.current = aiEmotion; }, [aiEmotion]);
  useEffect(() => { isAiSpeakingRef.current = isAiSpeaking; }, [isAiSpeaking]);
  useEffect(() => { isUserSpeakingRef.current = isUserSpeaking; }, [isUserSpeaking]);
  useEffect(() => { isAiThinkingRef.current = isAiThinking; }, [isAiThinking]);
  useEffect(() => { isMicOnRef.current = isMicOn; }, [isMicOn]);
  useEffect(() => { hasJoinedCallRef.current = hasJoinedCall; }, [hasJoinedCall]);
  useEffect(() => { avatarGenderRef.current = avatarGender; }, [avatarGender]);
  useEffect(() => { avatarNameRef.current = avatarName; }, [avatarName]);

  // Completely stop any speech, audio elements, and avatar animation
  const stopAllSpeech = useCallback(() => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current.currentTime = 0;
      activeAudioRef.current = null;
    }
    if (avatarRef.current?.stopSpeaking) {
      try {
        avatarRef.current.stopSpeaking();
      } catch (e) { }
    }
    setIsAiSpeaking(false);
    isAiSpeakingRef.current = false;
    lastSentMessageRef.current = '';
    lastAiSpeechRef.current = '';
    accumulatedSpeechRef.current = '';
    lastAiSpeechEndTimeRef.current = Date.now();

    // 🎙️ Immediately engage listener so Dakshita can speak without hesitation
    if (hasJoinedCallRef.current && isMicOnRef.current && !isAiThinkingRef.current) {
      setTimeout(() => {
        if (startListeningRef.current) startListeningRef.current();
      }, 100);
    }
  }, []);

  // Cleanup on unmount (guaranteed zero background audio/timers when switching tabs!)
  useEffect(() => {
    return () => {
      hasJoinedCallRef.current = false;
      activeRequestIdRef.current += 1;
      if (activeControllerRef.current) {
        try { activeControllerRef.current.abort(); } catch (e) { }
        activeControllerRef.current = null;
      }
      if (speechTimerRef.current) clearTimeout(speechTimerRef.current);
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      stopAllSpeech();
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onresult = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.onend = null;
          recognitionRef.current.abort();
        } catch (e) { }
        recognitionRef.current = null;
      }
    };
  }, [stopAllSpeech]);

  // Call duration counter
  useEffect(() => {
    let interval;
    if (hasJoinedCall) {
      interval = setInterval(() => setCallDuration((d) => d + 1), 1000);
    }
    return () => clearInterval(interval);
  }, [hasJoinedCall]);

  const formatTime = (secs) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${rem.toString().padStart(2, '0')}`;
  };

  // Dynamic 3D avatar pose: switch between listening and thinking without triggering re-renders
  useEffect(() => {
    if (avatarRef.current && typeof avatarRef.current.setStatus === 'function') {
      try {
        avatarRef.current.setStatus(isAiThinking ? 'thinking' : 'listening');
      } catch (e) { }
    }
  }, [isAiThinking]);

  // 👄 Active Lip Movement Sync Engine: Guarantees Maya's 3D mouth articulates dynamically with voice
  useEffect(() => {
    let animId;
    if (isAiSpeaking) {
      const animateMouth = () => {
        try {
          if (avatarRef.current) {
            const time = performance.now() / 110;
            const mouthOpen = Math.max(0, Math.sin(time) * 0.7 + Math.sin(time * 1.7) * 0.3);

            // Method 1: Official setMorph if available
            if (typeof avatarRef.current.setMorph === 'function') {
              avatarRef.current.setMorph('viseme_aa', mouthOpen * 0.85, 1);
              avatarRef.current.setMorph('viseme_O', mouthOpen * 0.45, 1);
            }

            // Method 2: Direct mesh morph target manipulation
            if (avatarRef.current.faceMeshes) {
              for (const mesh of avatarRef.current.faceMeshes) {
                if (!mesh.morphTargetDictionary || !mesh.morphTargetInfluences) continue;
                const aa = mesh.morphTargetDictionary['viseme_aa'];
                const O = mesh.morphTargetDictionary['viseme_O'];
                const PP = mesh.morphTargetDictionary['viseme_PP'];
                if (aa !== undefined) mesh.morphTargetInfluences[aa] = mouthOpen * 0.85;
                if (O !== undefined) mesh.morphTargetInfluences[O] = mouthOpen * 0.45;
                if (PP !== undefined) mesh.morphTargetInfluences[PP] = (1 - mouthOpen) * 0.15;
              }
            }
          }
        } catch (e) { }
        animId = requestAnimationFrame(animateMouth);
      };
      animId = requestAnimationFrame(animateMouth);
    } else {
      // Reset mouth to gentle natural closed/relaxed position
      try {
        if (avatarRef.current) {
          if (typeof avatarRef.current.setMorph === 'function') {
            avatarRef.current.setMorph('viseme_aa', 0, 1);
            avatarRef.current.setMorph('viseme_O', 0, 1);
          }
          if (avatarRef.current.faceMeshes) {
            for (const mesh of avatarRef.current.faceMeshes) {
              if (!mesh.morphTargetDictionary || !mesh.morphTargetInfluences) continue;
              const aa = mesh.morphTargetDictionary['viseme_aa'];
              const O = mesh.morphTargetDictionary['viseme_O'];
              const PP = mesh.morphTargetDictionary['viseme_PP'];
              if (aa !== undefined) mesh.morphTargetInfluences[aa] = 0;
              if (O !== undefined) mesh.morphTargetInfluences[O] = 0;
              if (PP !== undefined) mesh.morphTargetInfluences[PP] = 0;
            }
          }
        }
      } catch (e) { }
    }
    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [isAiSpeaking]);

  // Browser Web Speech fallback voice (specifically matched to gender & language)
  const speakBrowserFallback = useCallback((text, langId = currentLang, gender = avatarGender) => {
    return new Promise((resolve) => {
      if (!('speechSynthesis' in window)) {
        resolve();
        return;
      }
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      const targetLangObj = LANGUAGES.find((l) => l.id === langId) || LANGUAGES[0];
      utterance.lang = targetLangObj.voiceLang;

      const voices = window.speechSynthesis.getVoices();

      // Priority 1: Language match (Hindi / Marathi)
      let selectedVoice = null;
      if (langId === 'hi') {
        selectedVoice = voices.find((v) => v.lang.startsWith('hi') || v.name.toLowerCase().includes('hindi') || v.name.toLowerCase().includes('kalpana') || v.name.toLowerCase().includes('hemant'));
      } else if (langId === 'mr') {
        selectedVoice = voices.find((v) => v.lang.startsWith('mr') || v.name.toLowerCase().includes('marathi'));
      }

      // Priority 1b: Indian English voice on the visitor's device (en-IN)
      if (!selectedVoice && langId === 'en') {
        selectedVoice = voices.find((v) => {
          const n = v.name.toLowerCase();
          const indian = v.lang.toLowerCase().startsWith('en-in') || n.includes('heera') || n.includes('kavya') || n.includes('neerja') || n.includes('prabhat') || n.includes('ravi');
          const genderMatch = gender === 'female'
            ? (n.includes('heera') || n.includes('kavya') || n.includes('neerja') || n.includes('female'))
            : (n.includes('prabhat') || n.includes('ravi') || n.includes('male'));
          return indian && genderMatch;
        });
        if (selectedVoice) {
          utterance.pitch = gender === 'female' ? 1.12 : 0.95;
          utterance.rate = 1.05;
        }
      }

      // Priority 2: Gender match
      if (!selectedVoice) {
        if (gender === 'female') {
          selectedVoice = voices.find((v) => {
            const n = v.name.toLowerCase();
            return (n.includes('zira') || n.includes('female') || n.includes('samantha') || n.includes('kavya') || n.includes('google us english') || n.includes('google हिन्दी')) &&
              !n.includes('david') && !n.includes('mark') && !n.includes('george') && !n.includes('ravi');
          });
          utterance.pitch = 1.15; // Feminine pitch
          utterance.rate = 1.12; // Natural, brisk, lively friend pace
        } else {
          selectedVoice = voices.find((v) => {
            const n = v.name.toLowerCase();
            return n.includes('david') || n.includes('mark') || n.includes('male') || n.includes('ravi');
          });
          utterance.pitch = 0.95; // Male pitch
          utterance.rate = 1.10;
        }
      }

      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }

      utterance.onstart = () => setIsAiSpeaking(true);
      utterance.onend = () => {
        setIsAiSpeaking(false);
        resolve();
      };
      utterance.onerror = () => {
        setIsAiSpeaking(false);
        resolve();
      };

      window.speechSynthesis.speak(utterance);
    });
  }, [currentLang, avatarGender]);

  // Instant, Crisp Audio Engine with High-Fidelity 3D Neural Lip-Sync (Full Sentences, Zero Truncation)
  const speakAvatarAudio = useCallback(async (text, langId = currentLang, gender = avatarGender) => {
    stopAllSpeech();
    const clean = cleanSpeechText(text);
    lastAiSpeechRef.current = clean;
    speakStartTimeRef.current = performance.now();
    setIsAiSpeaking(true);
    isAiSpeakingRef.current = true;

    // Hard Echo Cancellation: Pause mic cleanly while Maya speaks
    stopListening();

    const langObj = LANGUAGES.find((l) => l.id === langId) || LANGUAGES[0];
    const ttsCode = langObj.ttsLang;
    // Speak COMPLETE sentences with zero length slice truncation!
    const characterVoice = gender === 'female' ? 'maya' : 'alex';
    const audioUrl = `${API_BASE}/api/tts?text=${encodeURIComponent(clean)}&lang=${ttsCode}&gender=${gender}&voice=${characterVoice}`;

    try {
      // 1. Fetch real neural audio bytes directly from backend
      const res = await fetch(audioUrl);
      if (!res.ok) throw new Error(`TTS server HTTP ${res.status}`);
      let audioBuffer = await res.arrayBuffer();
      // Real Indian male voice comes from the server now; only pitch-shift the Google fallback.
      if (gender === 'male' && res.headers.get('x-tts-engine') === 'google-fallback') {
        try {
          audioBuffer = await pitchShiftToMaleWav(audioBuffer, 0.85);
        } catch (pitchErr) {
          console.warn('Male pitch-shift skipped:', pitchErr.message);
        }
      }

      // 2. Ensure avatar instance is ready and speak with neural Oculus viseme lip sync
      if (avatarRef.current) {
        if (avatarRef.current.ready) {
          try { await avatarRef.current.ready; } catch (e) { }
        }
        if (typeof avatarRef.current.speak === 'function') {
          // Play with neural Oculus viseme lip sync and safety timeout so it never hangs
          const wordsCount = clean.split(/\s+/).length;
          const maxMs = Math.max(4500, wordsCount * 700 + 3500);
          await Promise.race([
            avatarRef.current.speak(audioBuffer),
            new Promise((resolve) => setTimeout(resolve, maxMs))
          ]);
          return;
        }
      }

      // 3. Fallback: If 3D avatar instance is unavailable, play genuine neural MP3 audio
      const audioBlob = new Blob([audioBuffer], { type: 'audio/mpeg' });
      const blobUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(blobUrl);
      activeAudioRef.current = audio;

      await new Promise((resolve, reject) => {
        audio.onended = () => { URL.revokeObjectURL(blobUrl); resolve(); };
        audio.onerror = (err) => { URL.revokeObjectURL(blobUrl); reject(err); };
        audio.play().catch(reject);
      });
    } catch (e) {
      console.warn('Speech playback issue:', e);
      await speakBrowserFallback(clean, langId, gender);
    } finally {
      activeAudioRef.current = null;
      lastAiSpeechEndTimeRef.current = Date.now();
      // Snappy 200ms buffer after speech ends so Dakshita can speak immediately without delay
      setTimeout(() => {
        setIsAiSpeaking(false);
        isAiSpeakingRef.current = false;
        lastSentMessageRef.current = '';
        lastAiSpeechRef.current = ''; // 🧹 Reset AI speech text so Dakshita's next turn is NEVER filtered by isEchoOfAi!
        accumulatedSpeechRef.current = '';
        lastAiSpeechEndTimeRef.current = Date.now();

        // 🎙️ GUARANTEED FRESH MIC: Maya finished speaking, re-engage listener immediately!
        startListening();
      }, 200);
    }
  }, [currentLang, avatarGender, stopAllSpeech, speakBrowserFallback]);

  // Robust Microphone Engine: Persistent Listening with Fresh Instances
  const startListening = useCallback(() => {
    if (!hasJoinedCallRef.current || !isMicOnRef.current || isAiSpeakingRef.current || isAiThinkingRef.current) {
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }

    // Always start every turn with clean speech buffers!
    accumulatedSpeechRef.current = '';
    lastSentMessageRef.current = '';

    // Discard any prior recognition cleanly
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch (e) { }
      recognitionRef.current = null;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = langConfig.voiceLang;

      recognition.onstart = () => {
        setIsUserSpeaking(false);
        lastSpeechTimeRef.current = Date.now();
      };

      recognition.onresult = (event) => {
        lastSpeechTimeRef.current = Date.now();
        if (isAiSpeakingRef.current || isAiThinkingRef.current) {
          setUserTranscriptPreview('');
          return;
        }

        let interim = '';
        let newlyFinal = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            newlyFinal += event.results[i][0].transcript + ' ';
          } else {
            interim += event.results[i][0].transcript;
          }
        }

        if (newlyFinal) {
          accumulatedSpeechRef.current = (accumulatedSpeechRef.current ? accumulatedSpeechRef.current + ' ' : '') + newlyFinal.trim();
        }

        const activeSentence = (accumulatedSpeechRef.current + (interim ? ' ' + interim : '')).trim();

        // Only block acoustic echo if Maya is currently speaking or within 400ms of speaker output
        if (isEchoOfAi(activeSentence, lastAiSpeechRef.current, isAiSpeakingRef.current, lastAiSpeechEndTimeRef.current)) {
          setUserTranscriptPreview('');
          return;
        }

        if (activeSentence) {
          setUserTranscriptPreview(activeSentence);
          setIsUserSpeaking(true);
        }

        // Patient silence detector (1400ms) - waits for full thought without cutting user off
        if (speechTimerRef.current) clearTimeout(speechTimerRef.current);
        if (isValidUserSpeech(activeSentence)) {
          speechTimerRef.current = setTimeout(() => {
            if (
              !isAiSpeakingRef.current &&
              !isAiThinkingRef.current &&
              Date.now() - lastAiSpeechEndTimeRef.current >= 300
            ) {
              const sentenceToSend = activeSentence.trim();
              if (sentenceToSend && sentenceToSend !== lastSentMessageRef.current) {
                lastSentMessageRef.current = sentenceToSend;
                accumulatedSpeechRef.current = '';
                setUserTranscriptPreview('');
                setIsUserSpeaking(false);
                if (handleSendMessageRef.current) handleSendMessageRef.current(sentenceToSend);
              }
            }
          }, 1400);
        }
      };

      recognition.onspeechstart = () => {
        lastSpeechTimeRef.current = Date.now();
        if (!isAiSpeakingRef.current && !isAiThinkingRef.current) {
          setIsUserSpeaking(true);
        }
      };

      recognition.onspeechend = () => {
        setIsUserSpeaking(false);
      };

      recognition.onerror = (e) => {
        setIsUserSpeaking(false);
        const err = e?.error;
        console.warn('SpeechRecognition error:', err);
        if (err === 'not-allowed') {
          console.error('Microphone access blocked in browser');
          return;
        }
        // In case onend does not fire on network/audio errors in Chrome, schedule auto-recovery
        if (isMicOnRef.current && hasJoinedCallRef.current && !isAiSpeakingRef.current && !isAiThinkingRef.current) {
          if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
          restartTimerRef.current = setTimeout(() => {
            startListening();
          }, 450);
        }
      };

      recognition.onend = () => {
        setIsUserSpeaking(false);
        if (isMicOnRef.current && hasJoinedCallRef.current && !isAiSpeakingRef.current && !isAiThinkingRef.current) {
          if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
          restartTimerRef.current = setTimeout(() => {
            startListening();
          }, 200);
        }
      };

      recognition.start();
      recognitionRef.current = recognition;
    } catch (e) {
      console.warn('SpeechRecognition creation failed:', e);
      if (isMicOnRef.current && hasJoinedCallRef.current && !isAiSpeakingRef.current && !isAiThinkingRef.current) {
        if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
        restartTimerRef.current = setTimeout(() => startListening(), 400);
      }
    }
  }, [langConfig.voiceLang]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  // 🛡️ Auto-Healing Speech Watchdog: Ensures microphone is running if disconnected without aborting live sessions
  useEffect(() => {
    const watchdog = setInterval(() => {
      if (
        hasJoinedCallRef.current &&
        isMicOnRef.current &&
        !isAiSpeakingRef.current &&
        !isAiThinkingRef.current
      ) {
        // ONLY revive if recognitionRef.current is genuinely null (stopped)
        // NEVER abort an active recognition session while user is speaking or listening!
        if (!recognitionRef.current) {
          if (startListeningRef.current) startListeningRef.current();
        }
      }
    }, 2500);

    return () => clearInterval(watchdog);
  }, []);

  const stopListening = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (speechTimerRef.current) clearTimeout(speechTimerRef.current);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch (e) { }
      recognitionRef.current = null;
    }
    setIsUserSpeaking(false);
  }, []);

  // Listen / Mute Controller
  useEffect(() => {
    if (hasJoinedCall && isMicOn) {
      startListening();
    } else {
      stopListening();
    }
    return () => stopListening();
  }, [hasJoinedCall, isMicOn, startListening, stopListening]);

  // User Webcam Video Stream & Mic Permission Request
  useEffect(() => {
    async function setupCamera() {
      if (isVideoOn && hasJoinedCall) {
        try {
          // Request audio: true so browser explicitly prompts & activates microphone permissions
          const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
          mediaStreamRef.current = stream;
          if (userVideoRef.current) {
            userVideoRef.current.srcObject = stream;
          }
        } catch (err) {
          console.warn('Camera/Mic permission or device error:', err);
          // If video+audio failed, try video only fallback
          try {
            const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            mediaStreamRef.current = fallbackStream;
            if (userVideoRef.current) {
              userVideoRef.current.srcObject = fallbackStream;
            }
          } catch (e) {
            setIsVideoOn(false);
          }
        }
      } else {
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((track) => track.stop());
          mediaStreamRef.current = null;
        }
      }
    }

    setupCamera();

    return () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [isVideoOn, hasJoinedCall]);

  // Truly Cooperating Conversational Message Sender (AI-Powered + Instant Fallback)
  const handleSendMessage = async (textToSend) => {
    const text = textToSend || inputText;
    if (!text || !text.trim()) return;

    // Instantly abort any previous in-flight AI request & stop previous speech so answers NEVER overlap!
    if (activeControllerRef.current) {
      try { activeControllerRef.current.abort(); } catch (e) { }
      activeControllerRef.current = null;
    }
    stopAllSpeech();
    stopListening();

    const currentRequestId = ++activeRequestIdRef.current;

    const trimmed = text.trim();
    setInputText('');
    setUserTranscriptPreview('');
    setUserCaption(`You: "${trimmed}"`);
    setIsAiThinking(true);
    isAiThinkingRef.current = true;

    // Check for gentle English grammar/fluency improvements
    const grammarTip = checkGentleGrammarTip(trimmed, currentLang);
    if (grammarTip) {
      setActiveCorrection(grammarTip);
      logMistakeTip(grammarTip);
      setTimeout(() => setActiveCorrection(null), 8500);
    }
    logPracticeSession('friend');

    try {
      // 1. Try AI-powered server brain FIRST with generous 7000ms timeout
      let aiReply = null;
      try {
        const controller = new AbortController();
        activeControllerRef.current = controller;
        const aiTimeout = setTimeout(() => controller.abort(), 10000);

        const activeGender = avatarGenderRef.current;
        const activeName = avatarNameRef.current;

        const res = await fetch(`${API_BASE}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmed,
            language: currentLang,
            avatarGender: activeGender,
            avatarName: activeName,
          }),
          signal: controller.signal,
        });
        clearTimeout(aiTimeout);

        if (currentRequestId === activeRequestIdRef.current && res.ok) {
          const data = await res.json();
          if (data.reply && data.reply.trim()) {
            aiReply = data.reply.trim();
          }
        }
      } catch (e) {
        // Fall back gracefully to conversational intelligence
      }

      if (currentRequestId !== activeRequestIdRef.current) return;

      // 2. Use AI reply if available, otherwise use local smart fallback
      const activeGender = avatarGenderRef.current;
      const activeName = avatarNameRef.current;
      let rawReply = aiReply || getConversationalReply(trimmed, currentLang, activeName);

      // In English mode: if a mistake was detected and AI didn't already speak a correction, weave in the gentle spoken tip
      if (currentLang === 'en' && grammarTip?.spokenTip) {
        const lowerReply = rawReply.toLowerCase();
        if (!lowerReply.includes('by the way') && !lowerReply.includes('say "') && !lowerReply.includes('tip:')) {
          rawReply = `${rawReply} ${grammarTip.spokenTip}`;
        }
      }

      const reply = cleanSpeechText(rawReply);

      // Dynamic Emotion & Action Detection for Maya/Alex
      const lower = reply.toLowerCase();
      let emotion = 'happy';
      if (/haha|hehe|chup|oye|shut up|lol|majdoor|servant|blushing|funny|joke|crazy/i.test(lower)) {
        emotion = 'laughing';
      } else if (/omg|what|really|tell me|spill|wait|seriously|no way|crush|boyfriend|date/i.test(lower)) {
        emotion = 'curious';
      } else if (/sad|crying|sorry|hug|hurt|lonely|upset|sweetie|darling|care/i.test(lower)) {
        emotion = 'empathy';
      }
      setAiEmotion(emotion);

      setAiCaption(`${activeName}: "${reply}"`);

      // 3. Maya or Alex speaks with natural, crisp pronunciation and moving lips
      await speakAvatarAudio(reply, currentLang, activeGender);
    } catch (err) {
      console.warn('handleSendMessage error:', err);
    } finally {
      // 🛡️ Bulletproof state safety: isAiThinking MUST be cleared so the mic can always listen!
      if (currentRequestId === activeRequestIdRef.current) {
        setIsAiThinking(false);
        isAiThinkingRef.current = false;
        if (!isAiSpeakingRef.current && hasJoinedCallRef.current && isMicOnRef.current) {
          setTimeout(() => {
            if (startListeningRef.current) startListeningRef.current();
          }, 250);
        }
      }
    }
  };

  useEffect(() => {
    handleSendMessageRef.current = handleSendMessage;
  });

  // Join Call Trigger: Speaks greeting immediately with genuine voice & lips
  const handleJoinCall = async () => {
    // 1. Instantly unlock browser Web Audio policy via user click gesture
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const dummyCtx = new AudioCtx();
        await dummyCtx.resume();
      }
    } catch (e) { }

    hasJoinedCallRef.current = true;
    setHasJoinedCall(true);
    setUserCaption('');
    setAiCaption(`${avatarName}: "${langConfig.greeting}"`);

    // 2. Ensure 3D avatar is ready then speak with moving lips
    if (avatarRef.current?.ready) {
      try { await avatarRef.current.ready; } catch (e) { }
    }
    await speakAvatarAudio(langConfig.greeting, currentLang, avatarGender);
  };

  // Leave Call Trigger: Guaranteed complete silence
  const handleLeaveCall = () => {
    stopAllSpeech();
    stopListening();
    setHasJoinedCall(false);
    if (onBack) onBack();
  };

  // Switch Language: Immediately stops previous voice and greets in new language
  const handleLanguageChange = (langId) => {
    stopAllSpeech();
    setCurrentLang(langId);
    const newLang = LANGUAGES.find((l) => l.id === langId) || LANGUAGES[0];
    setUserCaption('');
    setAiCaption(`${avatarName}: "${newLang.greeting}"`);
    speakAvatarAudio(newLang.greeting, langId, avatarGender);
  };

  // Switch Avatar: Immediately stops previous voice and introduces new companion
  const handleAvatarChange = (gender) => {
    stopAllSpeech();
    setAvatarGender(gender);
    const name = gender === 'female' ? 'Maya' : 'Alex';
    const introText = currentLang === 'hi'
      ? `नमस्ते दक्षिता जी! मैं ${name} हूँ, आपकी सच्ची साथी।`
      : currentLang === 'mr'
        ? `नमस्कार दक्षिता! मी ${name}, तुझा मित्र.`
        : `Hello Dakshita, ${name} here! I am right with you.`;

    setUserCaption('');
    setAiCaption(`${name}: "${introText}"`);
    speakAvatarAudio(introText, currentLang, gender);
  };

  // ==========================================
  // ACTIVE GOOGLE MEET CALL ROOM (With Pre-Mounted 3D Avatar)
  // ==========================================
  return (
    <div
      className={`relative flex flex-col bg-stone-950 text-white rounded-3xl overflow-hidden border border-stone-800 shadow-2xl transition-all ${isFullscreen ? 'fixed inset-0 z-50 rounded-none' : 'h-[84vh] my-2'
        }`}
    >
      {/* LOBBY MODAL OVERLAY (Pre-Join Screen - Avatar loads underneath in parallel!) */}
      {!hasJoinedCall && (
        <div className="absolute inset-0 z-50 bg-stone-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-xl w-full p-6 sm:p-8 rounded-3xl bg-stone-900 border border-stone-700 shadow-2xl text-center space-y-5 animate-in fade-in duration-200">
            <div className="w-20 h-20 mx-auto rounded-3xl overflow-hidden border-2 border-amber-400 shadow-md bg-stone-950 flex items-center justify-center">
              <Sparkles className="w-10 h-10 text-amber-400" />
            </div>

            <div className="space-y-1.5">
              <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-amber-400/20 text-amber-300 tracking-wide uppercase border border-amber-400/30">
                Safe Companion Video Room
              </span>
              <h2 className="text-2xl font-black text-white">
                Join 1-on-1 Call with {avatarName}
              </h2>
              <p className="text-xs sm:text-sm text-stone-400 max-w-md mx-auto">
                A private Google Meet-style safe haven with your caring 3D companion. Genuine voice, natural expressions, and active listening.
              </p>
            </div>

            {/* Avatar Gender Selection */}
            <div className="flex justify-center gap-3">
              <button
                onClick={() => setAvatarGender('female')}
                className={`px-4 py-2 rounded-2xl text-xs font-bold border transition cursor-pointer ${avatarGender === 'female'
                  ? 'bg-rose-500/20 border-rose-400 text-rose-300 ring-2 ring-rose-400/30'
                  : 'bg-stone-800 border-stone-700 text-stone-400'
                  }`}
              >
                👩 Maya (Gentle Caring Voice)
              </button>
              <button
                onClick={() => setAvatarGender('male')}
                className={`px-4 py-2 rounded-2xl text-xs font-bold border transition cursor-pointer ${avatarGender === 'male'
                  ? 'bg-indigo-500/20 border-indigo-400 text-indigo-300 ring-2 ring-indigo-400/30'
                  : 'bg-stone-800 border-stone-700 text-stone-400'
                  }`}
              >
                👨 Alex (Friendly Calm Voice)
              </button>
            </div>

            <div className="pt-2">
              <button
                onClick={handleJoinCall}
                className="w-full sm:w-auto px-8 py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-extrabold text-sm shadow-md hover:shadow-lg transition flex items-center justify-center gap-2 mx-auto cursor-pointer"
              >
                <Video className="w-5 h-5 text-stone-950" />
                <span>Join Video Call with {avatarName}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Top Header Bar */}
      <div className="px-5 py-3 bg-stone-900/90 border-b border-stone-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={handleLeaveCall}
            className="p-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 hover:text-white transition"
            title="Leave Call"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <h3 className="font-bold text-sm text-stone-100">
                1-on-1 Call with {avatarName}
              </h3>
              <span className="text-[11px] font-medium text-stone-400 bg-stone-800 px-2 py-0.5 rounded-md">
                {formatTime(callDuration)}
              </span>
            </div>
            <p className="text-[11px] text-stone-400">
              Language: <strong className="text-amber-300">{langConfig.label}</strong> • Neural Audio Active
            </p>
          </div>
        </div>

        {/* Right: Avatar & Maximize Controls */}
        <div className="flex items-center gap-2">
          {/* Gender Switcher */}
          <div className="flex items-center gap-1 bg-stone-800/80 border border-stone-700/80 p-1 rounded-xl">
            <button
              onClick={() => handleAvatarChange('female')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${avatarGender === 'female' ? 'bg-rose-600 text-white font-bold' : 'text-stone-400 hover:text-white'
                }`}
            >
              👩 Maya
            </button>
            <button
              onClick={() => handleAvatarChange('male')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${avatarGender === 'male' ? 'bg-indigo-600 text-white font-bold' : 'text-stone-400 hover:text-white'
                }`}
            >
              👨 Alex
            </button>
          </div>

          {/* Closed Captions (CC) Toggle */}
          <button
            onClick={() => setShowCaptions(!showCaptions)}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1 cursor-pointer ${showCaptions
                ? 'bg-amber-400 text-stone-950 border-amber-400 shadow-xs'
                : 'bg-stone-800 hover:bg-stone-700 text-stone-400 border-stone-700 hover:text-white'
              }`}
            title={showCaptions ? 'Hide Subtitles (Clean Video)' : 'Show Subtitles'}
          >
            <span>CC</span>
            <span className="text-[10px] hidden sm:inline">{showCaptions ? 'ON' : 'OFF'}</span>
          </button>

          {/* Maximize Button */}
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-2 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-300 hover:text-white transition"
            title={isFullscreen ? 'Exit Fullscreen' : 'Maximize Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Video Call Area (2-Tile Google Meet Grid) */}
      <div className="flex-1 p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4 relative overflow-hidden bg-stone-900/60">

        {/* Floating Real-Time English Growth / Correction Tip */}
        {activeCorrection && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 max-w-lg w-[90%] bg-amber-400 text-stone-950 px-4 py-2.5 rounded-2xl shadow-2xl border border-amber-300 flex items-start gap-3 animate-in fade-in slide-in-from-top-3 duration-200">
            <div className="p-1.5 rounded-xl bg-amber-500/80 text-stone-950 shrink-0 mt-0.5">
              <Sparkles className="w-4 h-4 fill-stone-950" />
            </div>
            <div className="flex-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-extrabold tracking-wide uppercase text-[10px] text-stone-900">
                  Bestie English Coach ✨
                </span>
                <button
                  onClick={() => setActiveCorrection(null)}
                  className="text-stone-900 hover:text-black font-bold text-sm px-1 leading-none"
                >
                  ✕
                </button>
              </div>
              <div className="mt-0.5">
                <span className="font-medium text-stone-800">Say: </span>
                <span className="bg-white/90 px-1.5 py-0.5 rounded-md font-bold text-amber-950 underline decoration-amber-500">
                  {activeCorrection.suggestion}
                </span>
              </div>
              <p className="text-[11px] text-stone-800/90 mt-0.5">
                {activeCorrection.reason}
              </p>
            </div>
          </div>
        )}

        {/* TILE 1: Left Screen (3D TALKING AVATAR WITH NEURAL LIPS & REAL VOICE) */}
        <div className="relative rounded-3xl overflow-hidden bg-stone-900 border-2 border-stone-800 flex items-center justify-center shadow-lg group">
          <div className="absolute inset-0 z-0 w-full h-full">
            <MemoizedAvatarView
              avatarRef={avatarRef}
              avatarUrl={avatarGender === 'female' ? '/avatars/female.glb' : '/avatars/male.glb'}
            />
          </div>

          {/* Top Status & Speaking Waves */}
          <div className="absolute top-4 left-4 z-20 flex items-center gap-2">
            <div className="flex items-center gap-2 bg-stone-950/75 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-stone-700/60 text-xs pointer-events-none">
              <span className={`w-2.5 h-2.5 rounded-full ${isAiSpeaking ? 'bg-amber-400 animate-ping' :
                  isAiThinking ? 'bg-indigo-400 animate-pulse' :
                    isUserSpeaking ? 'bg-sky-400 animate-pulse' : 'bg-emerald-400'
                }`} />
              <span className="font-semibold text-stone-200">
                {isAiSpeaking
                  ? `${avatarName} is speaking...`
                  : isAiThinking
                    ? `${avatarName} is thinking...`
                    : isUserSpeaking
                      ? `Listening to you...`
                      : `Listening to you...`}
              </span>
              {isAiSpeaking && (
                <div className="flex items-center gap-0.5 ml-1">
                  <span className="w-1 h-3.5 bg-amber-400 rounded-full animate-bounce" />
                  <span className="w-1 h-5 bg-amber-400 rounded-full animate-bounce delay-75" />
                  <span className="w-1 h-2.5 bg-amber-400 rounded-full animate-bounce delay-150" />
                </div>
              )}
            </div>

            {/* Tap to Interrupt Button */}
            {isAiSpeaking && (
              <button
                onClick={stopAllSpeech}
                className="bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold px-3 py-1.5 rounded-full shadow-lg transition flex items-center gap-1.5 cursor-pointer animate-in fade-in"
                title="Tap to make Maya pause and listen to you immediately"
              >
                <span>✋ Listen to me</span>
              </button>
            )}
          </div>

          {/* Name Tag */}
          <div className="absolute bottom-4 left-4 z-20 bg-stone-950/75 backdrop-blur-md border border-stone-700/60 px-3.5 py-1.5 rounded-xl flex items-center gap-2 pointer-events-none">
            <UserCheck className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-bold text-white tracking-wide">
              {avatarName} (3D Companion)
            </span>
          </div>
        </div>

        {/* TILE 2: Right Screen (USER SCREEN - DAKSHITA WITH REAL WEBCAM & MIC) */}
        <div className="relative rounded-3xl overflow-hidden bg-stone-900 border-2 border-stone-800 flex items-center justify-center shadow-lg">
          {isVideoOn ? (
            <video
              ref={userVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover transform -scale-x-100"
            />
          ) : (
            <div className="flex flex-col items-center justify-center p-6 text-center space-y-3">
              <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-stone-800 to-stone-700 border-2 border-stone-600 flex items-center justify-center text-3xl font-extrabold text-amber-300 shadow-md">
                D
              </div>
              <div>
                <h4 className="font-bold text-stone-200 text-base">Dakshita</h4>
                <p className="text-xs text-stone-500 mt-0.5">Camera is turned off</p>
              </div>
              <button
                onClick={() => setIsVideoOn(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-xs text-stone-300 font-medium transition"
              >
                <Video className="w-3.5 h-3.5 text-emerald-400" />
                <span>Turn Camera On</span>
              </button>
            </div>
          )}

          {/* User Status: Active Mic Listening Indicator & Recognized Words */}
          {!isAiSpeaking && !isAiThinking && isMicOn && !userTranscriptPreview && (
            <button
              onClick={() => {
                lastSpeechTimeRef.current = Date.now();
                startListening();
              }}
              className="absolute top-4 left-4 z-20 flex items-center gap-2 bg-stone-950/85 hover:bg-stone-900 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-emerald-500/50 hover:border-emerald-400 text-xs cursor-pointer animate-in fade-in transition shadow-md"
              title="Mic is active. Tap anytime to refresh if needed."
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span className="font-semibold text-emerald-300">Listening to you (Active)</span>
            </button>
          )}

          {userTranscriptPreview && (
            <div className="absolute top-4 left-4 right-4 z-20 flex items-center gap-2 bg-stone-950/85 backdrop-blur-md px-3.5 py-2 rounded-2xl border border-emerald-500/50 text-xs text-emerald-300 shadow-lg">
              <Radio className="w-4 h-4 text-emerald-400 animate-pulse shrink-0" />
              <span className="font-medium truncate">
                Hearing you: <strong className="text-white">"{userTranscriptPreview}"</strong>
              </span>
            </div>
          )}

          {isUserSpeaking && !userTranscriptPreview && (
            <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5 bg-emerald-500 text-stone-950 px-3 py-1 rounded-full text-xs font-bold animate-pulse">
              <Radio className="w-3.5 h-3.5" />
              <span>Listening to your voice...</span>
            </div>
          )}

          {/* Name Tag */}
          <div className="absolute bottom-4 left-4 z-20 bg-stone-950/75 backdrop-blur-md border border-stone-700/60 px-3.5 py-1.5 rounded-xl flex items-center gap-2">
            <span className="text-xs font-bold text-white tracking-wide">
              Dakshita (You)
            </span>
            {!isMicOn && <MicOff className="w-3.5 h-3.5 text-rose-500" />}
          </div>
        </div>
      </div>

      {/* DEDICATED LIVE CLOSED CAPTIONS DOCK (Google Meet Style - 100% Clear of Faces & Bodies) */}
      {showCaptions && (aiCaption || userCaption) && (
        <div className="px-6 py-2.5 bg-stone-950/95 border-t border-stone-800/80 flex items-center justify-center min-h-[48px] z-30 animate-in fade-in duration-150">
          <div className="max-w-3xl w-full flex items-center justify-center gap-3 text-center">
            {isAiSpeaking && aiCaption ? (
              <div className="inline-flex items-center gap-2.5 bg-stone-900/90 border border-stone-800 px-4 py-1.5 rounded-full shadow-lg text-xs sm:text-sm text-stone-200">
                <span className="text-amber-400 font-bold bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-full text-[11px] uppercase tracking-wider">
                  {avatarName}
                </span>
                <span className="text-stone-100 font-medium">
                  "{aiCaption.replace(new RegExp(`^${avatarName}:\\s*["']?|["']$`, 'gi'), '')}"
                </span>
              </div>
            ) : userCaption ? (
              <div className="inline-flex items-center gap-2.5 bg-stone-900/90 border border-stone-800 px-4 py-1.5 rounded-full shadow-lg text-xs sm:text-sm text-stone-200">
                <span className="text-emerald-400 font-bold bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-full text-[11px] uppercase tracking-wider">
                  You
                </span>
                <span className="text-stone-300 font-medium">
                  "{userCaption.replace(/^You:\s*["']?|["']$/gi, '')}"
                </span>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Real-time Text Input + Controls Bar */}
      <div className="px-6 py-3 bg-stone-900 border-t border-stone-800 flex items-center gap-3">
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSendMessage();
          }}
          placeholder={`Speak through mic or type in ${langConfig.label}... (e.g. "I am Dakshita, how are you?")`}
          className="flex-1 px-4 py-2.5 rounded-xl bg-stone-800 border border-stone-700 text-white placeholder-stone-400 text-xs sm:text-sm focus:outline-none focus:border-amber-400 transition"
        />

        <button
          onClick={() => handleSendMessage()}
          disabled={!inputText.trim()}
          className="p-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-stone-950 font-bold transition shadow-xs"
          title="Send"
        >
          <Send className="w-4 h-4" />
        </button>

        {/* Mic Toggle */}
        <button
          onClick={() => setIsMicOn(!isMicOn)}
          className={`p-2.5 rounded-xl border transition ${isMicOn
            ? 'bg-stone-800 hover:bg-stone-700 border-stone-700 text-white'
            : 'bg-rose-600 hover:bg-rose-500 border-rose-500 text-white'
            }`}
          title={isMicOn ? 'Mute Mic' : 'Unmute Mic'}
        >
          {isMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
        </button>

        {/* Video Toggle */}
        <button
          onClick={() => setIsVideoOn(!isVideoOn)}
          className={`p-2.5 rounded-xl border transition ${isVideoOn
            ? 'bg-stone-800 hover:bg-stone-700 border-stone-700 text-emerald-400'
            : 'bg-stone-800 hover:bg-stone-700 border-stone-700 text-stone-400'
            }`}
          title={isVideoOn ? 'Turn Video Off' : 'Turn Video On'}
        >
          {isVideoOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
        </button>

        {/* Leave Call Button */}
        <button
          onClick={handleLeaveCall}
          className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 transition shadow-sm ml-auto"
        >
          <PhoneOff className="w-4 h-4" />
          <span className="hidden sm:inline">Leave Call</span>
        </button>
      </div>
    </div>
  );
}
