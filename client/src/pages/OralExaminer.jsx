import React, { useState, useEffect, useRef, useCallback } from 'react';
import { pitchShiftToMaleWav } from '../utils/audioPitch';
import {
  Upload,
  FileText,
  Sparkles,
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Maximize2,
  Minimize2,
  BookOpen,
  Award,
  Send,
  Loader2,
  Check,
  UserCheck
} from 'lucide-react';
import { TalkingAvatarView } from '@interviewflowai/talking-avatar/react';
import { logPracticeSession } from '../utils/growthTracker';

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:5000';

// Safe JSON reader: prevents crashes like "Unexpected end of JSON input" if server is offline or returns empty body
async function safeParseJson(res) {
  const raw = await res.text();
  if (!raw || !raw.trim()) {
    throw new Error(`Empty response from server (HTTP ${res.status}). Make sure the backend server is running on port 5000.`);
  }
  try {
    return JSON.parse(raw);
  } catch (e) {
    throw new Error(`Invalid response from server (HTTP ${res.status}). Please check that the backend server is running.`);
  }
}

// Clean speech helper: removes emojis and asterisks so TTS reads natural human speech
function cleanSpeechText(text) {
  if (!text) return '';
  return text
    .replace(/[\u{1F300}-\u{1F9FF}\u{1FA00}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B50}\u{200D}\u{FE0F}]/gu, '')
    .replace(/\*[^*]*\*/g, '')
    .replace(/\b(heart hug|red heart|sparkling heart|hugs|giggles)\b/gi, '')
    .replace(/\*\*/g, '')
    .replace(/^["']|["']$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Acoustic Echo Shield: ONLY active while AI is playing audio or within 400ms cooldown
function isEchoOfAi(text, lastAiText, isSpeaking, speechEndTime) {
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

// Noise & whisper shield: accepts Devanagari, short affirmations, and valid English phrases
function isValidUserSpeech(text) {
  if (!text) return false;
  const t = text.trim().toLowerCase();
  if (/[\u0900-\u097F]/.test(t)) {
    return t.length >= 2;
  }
  const shortValid = ['hi', 'hey', 'yes', 'no', 'ok', 'okay', 'sure', 'yep', 'nope', 'help'];
  if (shortValid.includes(t)) return true;
  if (t.length < 3) return false;
  if (/^(um|uh|eh|ah|shh|hmm|hm|m|a|the)$/i.test(t)) return false;
  return true;
}

// Pitch-shift an MP3/audio ArrayBuffer down (for male voice) and return a WAV ArrayBuffer for TalkingAvatar.speak()
async function pitchShiftToWav(arrayBuffer, rate = 0.84) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const decodeCtx = new AudioCtx();
  const decoded = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
  await decodeCtx.close();

  const newLength = Math.ceil(decoded.length / rate);
  const offlineCtx = new OfflineAudioContext(decoded.numberOfChannels, newLength, decoded.sampleRate);
  const source = offlineCtx.createBufferSource();
  source.buffer = decoded;
  source.playbackRate.value = rate;
  source.connect(offlineCtx.destination);
  source.start(0);

  const rendered = await offlineCtx.startRendering();

  // Encode rendered AudioBuffer to 16-bit PCM WAV
  const numChannels = rendered.numberOfChannels;
  const sampleRate = rendered.sampleRate;
  const length = rendered.length * numChannels * 2;
  const wavBuffer = new ArrayBuffer(44 + length);
  const view = new DataView(wavBuffer);
  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, length, true);

  let offset = 44;
  for (let i = 0; i < rendered.length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, rendered.getChannelData(ch)[i] * 1.15));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return wavBuffer;
}

// 100% Stable Memoized 3D Avatar (Zero Flickering on timer ticks or captions)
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

export default function OralExaminer({ onBack, setActiveTab }) {
  // Navigation & Call State
  const [isInCall, setIsInCall] = useState(false);
  const [avatarGender, setAvatarGender] = useState('female'); // 'female' (Ananya) | 'male' (Rohan)
  const [isMicOn, setIsMicOn] = useState(true);
  const [isVideoOn, setIsVideoOn] = useState(true);
  const [showCaptions, setShowCaptions] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [callDuration, setCallDuration] = useState(0);

  // File Upload State
  const [uploadedFile, setUploadedFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [noteMetadata, setNoteMetadata] = useState(null);
  const [pastedNotes, setPastedNotes] = useState('');
  const [activeTabMode, setActiveTabMode] = useState('file'); // 'file' | 'paste'

  // Conversation & AI Status
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [userTranscriptPreview, setUserTranscriptPreview] = useState('');
  const [userCaption, setUserCaption] = useState('');
  const [aiCaption, setAiCaption] = useState('');
  const [inputText, setInputText] = useState('');
  const [conversationHistory, setConversationHistory] = useState([]);
  const [activeKeywordHelp, setActiveKeywordHelp] = useState(null);

  // Summary Modal State
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [summaryData, setSummaryData] = useState(null);
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);

  // Core Refs (prevents stale closures inside SpeechRecognition callbacks & timers!)
  const avatarRef = useRef(null);
  const userVideoRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const recognitionRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const restartTimerRef = useRef(null);
  const activeAudioRef = useRef(null);
  const activeRequestIdRef = useRef(0);
  const activeControllerRef = useRef(null);
  const fileInputRef = useRef(null);

  const lastAiSpeechRef = useRef('');
  const lastAiSpeechEndTimeRef = useRef(0);
  const lastSentMessageRef = useRef('');
  const accumulatedSpeechRef = useRef('');
  const startListeningRef = useRef(null);

  const isMicOnRef = useRef(true);
  const isInCallRef = useRef(false);
  const isAiSpeakingRef = useRef(false);
  const isAiThinkingRef = useRef(false);
  const isUserSpeakingRef = useRef(false);
  const conversationHistoryRef = useRef([]);
  const handleUserAnswerRef = useRef(null);

  useEffect(() => { isMicOnRef.current = isMicOn; }, [isMicOn]);
  useEffect(() => { isInCallRef.current = isInCall; }, [isInCall]);
  useEffect(() => { isAiSpeakingRef.current = isAiSpeaking; }, [isAiSpeaking]);
  useEffect(() => { isAiThinkingRef.current = isAiThinking; }, [isAiThinking]);
  useEffect(() => { isUserSpeakingRef.current = isUserSpeaking; }, [isUserSpeaking]);
  useEffect(() => { conversationHistoryRef.current = conversationHistory; }, [conversationHistory]);

  // Distinct Module 4 Mentor Names & Brand-New 3D Models (Module 3's Maya & Alex remain separate!)
  const avatarName = avatarGender === 'female' ? 'Ananya' : 'Rohan';
  const avatarUrl = avatarGender === 'female' ? '/avatars/mentor-female.glb' : '/avatars/male.glb';

  const formatTime = (secs) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${rem.toString().padStart(2, '0')}`;
  };

  // Call Timer
  useEffect(() => {
    let interval;
    if (isInCall) {
      interval = setInterval(() => setCallDuration((d) => d + 1), 1000);
    }
    return () => clearInterval(interval);
  }, [isInCall]);

  // Stop Listening Cleanly
  const stopListening = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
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
    setIsUserSpeaking(false);
    isUserSpeakingRef.current = false;
  }, []);

  // Stop All Speech & Audio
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
      try { avatarRef.current.stopSpeaking(); } catch (e) { }
    }
    setIsAiSpeaking(false);
    isAiSpeakingRef.current = false;
    lastSentMessageRef.current = '';
    lastAiSpeechRef.current = '';
    accumulatedSpeechRef.current = '';
    lastAiSpeechEndTimeRef.current = Date.now();

    if (isInCallRef.current && isMicOnRef.current && !isAiThinkingRef.current) {
      setTimeout(() => {
        if (startListeningRef.current) startListeningRef.current();
      }, 150);
    }
  }, []);

  // Cleanup on unmount (guaranteed zero background audio/timers when switching tabs!)
  useEffect(() => {
    return () => {
      isInCallRef.current = false;
      activeRequestIdRef.current += 1;
      if (activeControllerRef.current) {
        try { activeControllerRef.current.abort(); } catch (e) { }
        activeControllerRef.current = null;
      }
      stopAllSpeech();
      stopListening();
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, [stopAllSpeech, stopListening]);

  // Dynamic 3D Avatar Pose ('thinking' vs 'listening')
  useEffect(() => {
    if (avatarRef.current && typeof avatarRef.current.setStatus === 'function') {
      try {
        avatarRef.current.setStatus(isAiThinking ? 'thinking' : 'listening');
      } catch (e) { }
    }
  }, [isAiThinking]);

  // Dual Lip Articulation Safety Loop + Clean Neutral Rest Reset
  useEffect(() => {
    let animId;
    if (isAiSpeaking) {
      const animateMouth = () => {
        try {
          if (avatarRef.current) {
            const time = performance.now() / 110;
            const mouthOpen = Math.max(0, Math.sin(time) * 0.7 + Math.sin(time * 1.7) * 0.3);
            if (typeof avatarRef.current.setMorph === 'function') {
              avatarRef.current.setMorph('viseme_aa', mouthOpen * 0.85, 1);
              avatarRef.current.setMorph('viseme_O', mouthOpen * 0.45, 1);
            }
          }
        } catch (e) { }
        animId = requestAnimationFrame(animateMouth);
      };
      animId = requestAnimationFrame(animateMouth);
    } else {
      try {
        if (avatarRef.current && typeof avatarRef.current.setMorph === 'function') {
          avatarRef.current.setMorph('viseme_aa', 0, 1);
          avatarRef.current.setMorph('viseme_O', 0, 1);
        }
      } catch (e) { }
    }
    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [isAiSpeaking]);

  // Gender-Matched Browser Web Speech Fallback
  const speakBrowserFallback = useCallback((text, gender = avatarGender) => {
    return new Promise((resolve) => {
      if (!('speechSynthesis' in window)) {
        resolve();
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-IN';
      const voices = window.speechSynthesis.getVoices();

      // Indian English voice first (en-IN), then any gender-matched voice
      let selectedVoice = voices.find((v) => {
        const n = v.name.toLowerCase();
        const indian = v.lang.toLowerCase().startsWith('en-in') || n.includes('heera') || n.includes('kavya') || n.includes('neerja') || n.includes('prabhat') || n.includes('ravi');
        const genderMatch = gender === 'female'
          ? (n.includes('heera') || n.includes('kavya') || n.includes('neerja') || n.includes('female'))
          : (n.includes('prabhat') || n.includes('ravi') || n.includes('male'));
        return indian && genderMatch;
      }) || null;
      if (selectedVoice) {
        utterance.pitch = gender === 'female' ? 1.12 : 0.95;
        utterance.rate = 1.05;
      } else if (gender === 'female') {
        selectedVoice = voices.find((v) => {
          const n = v.name.toLowerCase();
          return (n.includes('zira') || n.includes('female') || n.includes('samantha') || n.includes('kavya') || n.includes('heera') || n.includes('google')) &&
            !n.includes('david') && !n.includes('mark') && !n.includes('ravi');
        });
        utterance.pitch = 1.12;
        utterance.rate = 1.05;
      } else {
        selectedVoice = voices.find((v) => {
          const n = v.name.toLowerCase();
          return n.includes('david') || n.includes('mark') || n.includes('male') || n.includes('ravi') || n.includes('prabhat');
        });
        utterance.pitch = 0.95;
        utterance.rate = 1.05;
      }
      if (selectedVoice) utterance.voice = selectedVoice;

      utterance.onstart = () => {
        setIsAiSpeaking(true);
        isAiSpeakingRef.current = true;
      };
      utterance.onend = () => {
        setIsAiSpeaking(false);
        isAiSpeakingRef.current = false;
        resolve();
      };
      utterance.onerror = () => {
        setIsAiSpeaking(false);
        isAiSpeakingRef.current = false;
        resolve();
      };
      window.speechSynthesis.speak(utterance);
    });
  }, [avatarGender]);

  // Robust Audio Engine with Neural Oculus Viseme Lip-Sync (AudioBuffer -> avatarRef.current.speak)
  const speakAvatarAudio = useCallback(async (text, gender = avatarGender) => {
    if (!isInCallRef.current) return;
    stopAllSpeech();
    const clean = cleanSpeechText(text);
    if (!clean) return;

    lastAiSpeechRef.current = clean;
    setIsAiSpeaking(true);
    isAiSpeakingRef.current = true;

    // Hardware Echo Prevention: Suspend mic while mentor speaks
    stopListening();

    const characterVoice = gender === 'female' ? 'ananya' : 'rohan';
    const ttsUrl = `${API_BASE}/api/tts?text=${encodeURIComponent(clean)}&lang=en&gender=${gender}&voice=${characterVoice}`;

    try {
      const res = await fetch(ttsUrl);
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
      if (!isInCallRef.current) return;

      if (avatarRef.current) {
        if (avatarRef.current.ready) {
          try { await avatarRef.current.ready; } catch (e) { }
        }
        if (typeof avatarRef.current.speak === 'function') {
          const wordsCount = clean.split(/\s+/).length;
          const maxMs = Math.max(4500, wordsCount * 750 + 3500);
          await Promise.race([
            avatarRef.current.speak(audioBuffer),
            new Promise((resolve) => setTimeout(resolve, maxMs))
          ]);
          return;
        }
      }

      // Fallback Blob player if avatar canvas isn't ready
      const audioBlob = new Blob([audioBuffer], { type: 'audio/mpeg' });
      const blobUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(blobUrl);
      activeAudioRef.current = audio;

      await new Promise((resolve, reject) => {
        audio.onended = () => { URL.revokeObjectURL(blobUrl); resolve(); };
        audio.onerror = (err) => { URL.revokeObjectURL(blobUrl); reject(err); };
        audio.play().catch(reject);
      });
    } catch (err) {
      console.warn('TTS playback fallback:', err.message);
      await speakBrowserFallback(clean, gender);
    } finally {
      activeAudioRef.current = null;
      lastAiSpeechEndTimeRef.current = Date.now();
      setTimeout(() => {
        setIsAiSpeaking(false);
        isAiSpeakingRef.current = false;
        lastSentMessageRef.current = '';
        lastAiSpeechRef.current = ''; // Clear buffer so Dakshita's reply is never rejected as echo!
        accumulatedSpeechRef.current = '';
        lastAiSpeechEndTimeRef.current = Date.now();

        if (isInCallRef.current && isMicOnRef.current && !isAiThinkingRef.current && startListeningRef.current) {
          startListeningRef.current();
        }
      }, 50);
    }
  }, [avatarGender, stopAllSpeech, stopListening, speakBrowserFallback]);

  // Persistent Indian English (en-IN) Microphone Listener (Zero stale closures!)
  const startListening = useCallback(() => {
    if (!isInCallRef.current || !isMicOnRef.current || isAiSpeakingRef.current || isAiThinkingRef.current) {
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }

    accumulatedSpeechRef.current = '';
    lastSentMessageRef.current = '';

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
      recognition.lang = 'en-IN';

      recognition.onstart = () => {
        setIsUserSpeaking(false);
        isUserSpeakingRef.current = false;
      };

      recognition.onresult = (event) => {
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

        // Time-gated Echo Shield
        if (isEchoOfAi(activeSentence, lastAiSpeechRef.current, isAiSpeakingRef.current, lastAiSpeechEndTimeRef.current)) {
          setUserTranscriptPreview('');
          return;
        }

        if (activeSentence) {
          setUserTranscriptPreview(activeSentence);
          setIsUserSpeaking(true);
          isUserSpeakingRef.current = true;
        }

        // 1400ms Patient Silence Timer
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        if (isValidUserSpeech(activeSentence)) {
          silenceTimerRef.current = setTimeout(() => {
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
                isUserSpeakingRef.current = false;
                if (handleUserAnswerRef.current) {
                  handleUserAnswerRef.current(sentenceToSend, false);
                }
              }
            }
          }, 950);
        }
      };

      recognition.onspeechstart = () => {
        if (!isAiSpeakingRef.current && !isAiThinkingRef.current) {
          setIsUserSpeaking(true);
          isUserSpeakingRef.current = true;
        }
      };

      recognition.onspeechend = () => {
        setIsUserSpeaking(false);
        isUserSpeakingRef.current = false;
      };

      recognition.onerror = (e) => {
        setIsUserSpeaking(false);
        isUserSpeakingRef.current = false;
        const err = e?.error;
        if (err === 'not-allowed') {
          console.error('Microphone permission denied by browser');
          return;
        }
        if (isMicOnRef.current && isInCallRef.current && !isAiSpeakingRef.current && !isAiThinkingRef.current) {
          if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
          restartTimerRef.current = setTimeout(() => startListening(), 450);
        }
      };

      recognition.onend = () => {
        setIsUserSpeaking(false);
        isUserSpeakingRef.current = false;
        if (isMicOnRef.current && isInCallRef.current && !isAiSpeakingRef.current && !isAiThinkingRef.current) {
          if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
          restartTimerRef.current = setTimeout(() => startListening(), 200);
        }
      };

      recognition.start();
      recognitionRef.current = recognition;
    } catch (e) {
      console.warn('SpeechRecognition start failed:', e.message);
      if (isMicOnRef.current && isInCallRef.current && !isAiSpeakingRef.current && !isAiThinkingRef.current) {
        if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
        restartTimerRef.current = setTimeout(() => startListening(), 400);
      }
    }
  }, []);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  // 🛡️ Auto-Healing Speech Watchdog (same reliability engine as Module 3!)
  useEffect(() => {
    const watchdog = setInterval(() => {
      if (
        isInCallRef.current &&
        isMicOnRef.current &&
        !isAiSpeakingRef.current &&
        !isAiThinkingRef.current &&
        !recognitionRef.current
      ) {
        if (startListeningRef.current) startListeningRef.current();
      }
    }, 2500);

    return () => clearInterval(watchdog);
  }, []);

  // Listen / Mute Controller
  useEffect(() => {
    if (isInCall && isMicOn) {
      startListening();
    } else {
      stopListening();
    }
    return () => stopListening();
  }, [isInCall, isMicOn, startListening, stopListening]);

  // Webcam Video Stream & Mic Permission Effect (runs cleanly AFTER View 2 mounts)
  useEffect(() => {
    async function setupCamera() {
      if (isVideoOn && isInCall) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
          mediaStreamRef.current = stream;
          if (userVideoRef.current) {
            userVideoRef.current.srcObject = stream;
          }
        } catch (err) {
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
  }, [isVideoOn, isInCall]);

  // Send User Answer (or "I'm Stuck" prompt) to Academic Mentor AI
  const handleUserAnswer = async (text, isExplicitStuck = false) => {
    if (!text && !isExplicitStuck) return;

    if (activeControllerRef.current) {
      try { activeControllerRef.current.abort(); } catch (e) { }
      activeControllerRef.current = null;
    }
    stopAllSpeech();
    stopListening();

    const currentRequestId = ++activeRequestIdRef.current;

    const userMessage = isExplicitStuck
      ? 'I am stuck and not sure what keywords I am missing. Can you guide me on how to frame this answer?'
      : text.trim();

    setUserTranscriptPreview('');
    setUserCaption(`You: "${userMessage}"`);
    setInputText('');
    setIsAiThinking(true);
    isAiThinkingRef.current = true;
    setIsUserSpeaking(false);

    const newHistory = [...conversationHistoryRef.current, { role: 'user', content: userMessage }];
    conversationHistoryRef.current = newHistory;
    setConversationHistory(newHistory);

    try {
      const controller = new AbortController();
      activeControllerRef.current = controller;
      const aiTimeout = setTimeout(() => controller.abort(), 8000);

      const response = await fetch(`${API_BASE}/api/examiner/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMessage,
          history: newHistory,
          noteContent: noteMetadata?.extractedText || pastedNotes,
          avatarName,
          isInitial: false,
        }),
        signal: controller.signal,
      });
      clearTimeout(aiTimeout);

      const data = await safeParseJson(response);
      if (currentRequestId !== activeRequestIdRef.current) return;

      const reply = cleanSpeechText(
        data.reply || "You are very close! Try stating the main definition first, and let us walk through the next concept together."
      );

      const updatedHistory = [...newHistory, { role: 'assistant', content: reply }];
      conversationHistoryRef.current = updatedHistory;
      setConversationHistory(updatedHistory);
      setAiCaption(`${avatarName}: "${reply}"`);

      if (reply.toLowerCase().includes('missing') || reply.toLowerCase().includes('frame') || reply.toLowerCase().includes('key term')) {
        setActiveKeywordHelp(reply);
      }

      await speakAvatarAudio(reply, avatarGender);
    } catch (err) {
      if (currentRequestId !== activeRequestIdRef.current) return;
      console.warn('Mentor chat fallback:', err.message);
      const fallback = "You are on the right track! Focus on mentioning the core mechanism and primary keyword from your notes. Want to try framing that again or move to the next concept?";
      setAiCaption(`${avatarName}: "${fallback}"`);
      await speakAvatarAudio(fallback, avatarGender);
    } finally {
      if (currentRequestId === activeRequestIdRef.current) {
        setIsAiThinking(false);
        isAiThinkingRef.current = false;
        if (!isAiSpeakingRef.current && isInCallRef.current && isMicOnRef.current && startListeningRef.current) {
          setTimeout(() => {
            if (startListeningRef.current) startListeningRef.current();
          }, 250);
        }
      }
    }
  };

  useEffect(() => {
    handleUserAnswerRef.current = handleUserAnswer;
  });

  // Start Call Handler (unlocks browser AudioContext + opens video room + gets Question 1)
  const handleStartCall = async () => {
    if (!noteMetadata && !pastedNotes.trim()) {
      setUploadError('Please upload a file or paste your notes first!');
      return;
    }

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const dummyCtx = new AudioCtx();
        await dummyCtx.resume();
      }
    } catch (e) { }

    isInCallRef.current = true;
    setIsInCall(true);
    setCallDuration(0);
    setUserCaption('');
    setUserTranscriptPreview('');
    setActiveKeywordHelp(null);
    setAiCaption(`${avatarName} is reviewing your notes and joining...`);
    setIsAiThinking(true);
    isAiThinkingRef.current = true;

    try {
      const res = await fetch(`${API_BASE}/api/examiner/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: 'Hello! I am ready to review my notes.',
          history: [],
          noteContent: (noteMetadata?.extractedText || pastedNotes).slice(0, 1200),
          avatarName,
          isInitial: true,
        }),
      });

      const data = await safeParseJson(res);
      const initialGreeting = cleanSpeechText(
        data.reply || `Hey Dakshita! Welcome to our study call. I reviewed your notes on ${noteMetadata?.subject || 'your topics'}. To start, how would you explain the main concept in your own words?`
      );

      setIsAiThinking(false);
      isAiThinkingRef.current = false;
      setAiCaption(`${avatarName}: "${initialGreeting}"`);
      const initialHistory = [{ role: 'assistant', content: initialGreeting }];
      conversationHistoryRef.current = initialHistory;
      setConversationHistory(initialHistory);

      if (avatarRef.current?.ready) {
        try { await avatarRef.current.ready; } catch (e) { }
      }
      await speakAvatarAudio(initialGreeting, avatarGender);
    } catch (e) {
      setIsAiThinking(false);
      isAiThinkingRef.current = false;
      const fallback = `Hey Dakshita! I am ${avatarName}, and it is great to study with you today. Looking at your notes on ${noteMetadata?.subject || 'this topic'}, how would you explain the first key concept in your own words?`;
      setAiCaption(`${avatarName}: "${fallback}"`);
      const initialHistory = [{ role: 'assistant', content: fallback }];
      conversationHistoryRef.current = initialHistory;
      setConversationHistory(initialHistory);
      await speakAvatarAudio(fallback, avatarGender);
    }
  };

  // End Call & Generate Clean Summary
  const handleEndCall = async () => {
    isInCallRef.current = false;
    activeRequestIdRef.current += 1;
    if (activeControllerRef.current) {
      try { activeControllerRef.current.abort(); } catch (e) { }
      activeControllerRef.current = null;
    }
    stopAllSpeech();
    stopListening();
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    setIsInCall(false);
    setIsGeneratingSummary(true);
    setShowSummaryModal(true);

    try {
      const res = await fetch(`${API_BASE}/api/examiner/summary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          history: conversationHistoryRef.current,
          subject: noteMetadata?.subject || 'Study Concepts',
        }),
      });

      const summary = await safeParseJson(res);
      setSummaryData(summary);
      if (conversationHistoryRef.current.some((h) => h.role === 'user')) {
        logPracticeSession('examiner', `Reviewed "${noteMetadata?.subject || 'Study Notes'}" in Oral Concept Mentor`);
      }
    } catch (err) {
      setSummaryData({
        questionsAnswered: conversationHistoryRef.current.filter((h) => h.role === 'user').length,
        overallFeedback: 'Great concept review session! You clarified your core understanding from the uploaded material.',
        keywordsToRemember: ['Core definition precision', 'Key mechanism steps'],
        framingTips: ['State the direct definition first before giving an example.'],
      });
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  // Handle File Upload (PDF, Image, TXT)
  const handleFileUpload = async (file) => {
    if (!file) return;
    setUploadedFile(file);
    setIsUploading(true);
    setUploadError(null);

    const formData = new FormData();
    formData.append('noteFile', file);

    try {
      const res = await fetch(`${API_BASE}/api/examiner/upload`, {
        method: 'POST',
        body: formData,
      });

      const data = await safeParseJson(res);
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to process file');
      }

      setNoteMetadata(data);
    } catch (err) {
      const msg = err.message === 'Failed to fetch' || err.name === 'TypeError'
        ? 'Backend server on port 5000 is not running. Please start it in a terminal: cd server ; node index.js'
        : err.message;
      setUploadError(msg);
    } finally {
      setIsUploading(false);
    }
  };

  // Handle Pasted Notes
  const handlePastedNotesSubmit = async () => {
    if (!pastedNotes.trim()) return;
    setIsUploading(true);
    setUploadError(null);

    try {
      const res = await fetch(`${API_BASE}/api/examiner/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          textNotes: pastedNotes,
          title: 'Custom Notes',
        }),
      });

      const data = await safeParseJson(res);
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to process notes');
      }

      setNoteMetadata(data);
    } catch (err) {
      const msg = err.message === 'Failed to fetch' || err.name === 'TypeError'
        ? 'Backend server on port 5000 is not running. Please start it in a terminal: cd server ; node index.js'
        : err.message;
      setUploadError(msg);
    } finally {
      setIsUploading(false);
    }
  };

  // ==========================================
  // VIEW 1: PRE-CALL SETUP & UPLOAD SCREEN
  // ==========================================
  if (!isInCall) {
    return (
      <div className="max-w-4xl mx-auto space-y-8 pb-16">
        {/* Top Header */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => {
              if (onBack) onBack();
              else if (setActiveTab) setActiveTab('dashboard');
            }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-stone-200 text-stone-600 hover:text-stone-900 hover:bg-stone-100/70 text-xs font-semibold transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Dashboard</span>
          </button>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200/80 text-indigo-700 text-xs font-medium">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
            <span>Interactive Concept Mentor Room</span>
          </div>
        </div>

        {/* Hero Card */}
        <div className="rounded-3xl bg-white border border-stone-200/90 p-6 sm:p-8 shadow-xs space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-stone-100 text-stone-700 text-xs font-medium">
            <BookOpen className="w-3.5 h-3.5 text-amber-600" />
            <span>No Stress • No Written Exam • Friendly Concept Clarity</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
            Oral Concept Mentor & Notes Video Call
          </h1>
          <p className="text-stone-500 text-sm sm:text-base leading-relaxed max-w-2xl">
            Upload your lecture notes, textbook PDF, or a photo of handwritten notes. Your 3D AI mentor will jump on a video call with you, discuss your topics one-by-one, point out any missing keywords if you get stuck, and show you how to frame answers cleanly!
          </p>
        </div>

        {/* Setup Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* LEFT: Upload or Paste Notes */}
          <div className="md:col-span-7 space-y-5">
            <div className="bg-white border border-stone-200/90 rounded-3xl p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-indigo-600" />
                  <span>Step 1: Provide Your Study Material</span>
                </h3>
                <div className="flex gap-1 bg-stone-100 p-1 rounded-xl text-xs font-medium">
                  <button
                    onClick={() => setActiveTabMode('file')}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${activeTabMode === 'file' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'}`}
                  >
                    Upload File
                  </button>
                  <button
                    onClick={() => setActiveTabMode('paste')}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${activeTabMode === 'paste' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'}`}
                  >
                    Paste Text
                  </button>
                </div>
              </div>

              {activeTabMode === 'file' ? (
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.txt,.md"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e.target.files[0])}
                  />

                  <div
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleFileUpload(e.dataTransfer.files[0]);
                    }}
                    className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition flex flex-col items-center justify-center gap-3 ${
                      noteMetadata
                        ? 'border-emerald-300 bg-emerald-50/40'
                        : isUploading
                        ? 'border-indigo-300 bg-indigo-50/30'
                        : 'border-stone-300 hover:border-indigo-400 bg-stone-50/50 hover:bg-stone-50'
                    }`}
                  >
                    {isUploading ? (
                      <div className="py-4 space-y-2">
                        <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
                        <p className="text-xs font-semibold text-stone-700">Reading & extracting concepts with Gemini...</p>
                      </div>
                    ) : noteMetadata ? (
                      <div className="py-2 space-y-2">
                        <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                          <CheckCircle2 className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-stone-900">{noteMetadata.fileName}</p>
                          <p className="text-[11px] text-stone-500">
                            Subject: <span className="font-semibold text-emerald-700">{noteMetadata.subject}</span> ({noteMetadata.wordCount} words)
                          </p>
                        </div>
                        <span className="text-[10px] font-medium text-stone-400 underline">Click to replace file</span>
                      </div>
                    ) : (
                      <>
                        <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shadow-xs">
                          <Upload className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-stone-900">Drag & drop your study file here</p>
                          <p className="text-[11px] text-stone-400 mt-0.5">Supports PDF lecture slides, handwritten note photos, PNG, JPG, or TXT</p>
                        </div>
                        <button
                          type="button"
                          className="px-3.5 py-1.5 rounded-xl bg-stone-900 text-white text-xs font-medium hover:bg-stone-800 transition"
                        >
                          Browse Files
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <textarea
                    rows={5}
                    value={pastedNotes}
                    onChange={(e) => setPastedNotes(e.target.value)}
                    placeholder="Paste your syllabus topics, definitions, or lecture notes here (e.g. Operating Systems: Process vs Thread, Deadlock conditions...)"
                    className="w-full p-3.5 rounded-2xl border border-stone-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none font-sans"
                  />
                  <button
                    onClick={handlePastedNotesSubmit}
                    disabled={!pastedNotes.trim() || isUploading}
                    className="w-full py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white text-xs font-medium transition shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>Confirm & Extract Concepts</span>
                  </button>
                </div>
              )}

              {uploadError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              {noteMetadata?.topics && noteMetadata.topics.length > 0 && (
                <div className="pt-2 space-y-2">
                  <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">
                    Topics Detected for Discussion:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {noteMetadata.topics.map((topic, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-700 text-xs font-medium"
                      >
                        ✓ {topic}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Mentor Selector (Ananya vs Rohan — Distinct Module 4 3D Characters!) */}
          <div className="md:col-span-5 space-y-5">
            <div className="bg-white border border-stone-200/90 rounded-3xl p-6 shadow-xs space-y-5 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-stone-900 mb-1">
                  Step 2: Choose Your Academic Mentor
                </h3>
                <p className="text-xs text-stone-400 mb-4">
                  Fresh 3D mentors designed specifically for concept clarity—acting like a supportive teacher.
                </p>

                <div className="grid grid-cols-2 gap-3">
                  {/* Card 1: Ananya */}
                  <div
                    onClick={() => setAvatarGender('female')}
                    className={`p-4 rounded-2xl border text-center cursor-pointer transition space-y-2.5 ${
                      avatarGender === 'female'
                        ? 'border-indigo-600 bg-indigo-50/50 shadow-xs'
                        : 'border-stone-200 hover:border-stone-300 bg-white'
                    }`}
                  >
                    <div className="w-14 h-14 mx-auto rounded-2xl bg-violet-100 text-violet-700 flex items-center justify-center text-2xl shadow-xs">
                      👩‍🏫
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-stone-900">Talk with Ananya</h4>
                      <p className="text-[10px] text-stone-500">Female Mentor</p>
                    </div>
                    {avatarGender === 'female' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700">
                        <Check className="w-3 h-3" /> Selected
                      </span>
                    )}
                  </div>

                  {/* Card 2: Rohan */}
                  <div
                    onClick={() => setAvatarGender('male')}
                    className={`p-4 rounded-2xl border text-center cursor-pointer transition space-y-2.5 ${
                      avatarGender === 'male'
                        ? 'border-indigo-600 bg-indigo-50/50 shadow-xs'
                        : 'border-stone-200 hover:border-stone-300 bg-white'
                    }`}
                  >
                    <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center text-2xl shadow-xs">
                      👨‍🏫
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-stone-900">Talk with Rohan</h4>
                      <p className="text-[10px] text-stone-500">Male Mentor</p>
                    </div>
                    {avatarGender === 'male' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700">
                        <Check className="w-3 h-3" /> Selected
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-stone-100 space-y-2">
                <button
                  onClick={handleStartCall}
                  disabled={!noteMetadata && !pastedNotes.trim()}
                  className="w-full py-3.5 rounded-2xl bg-stone-900 hover:bg-stone-800 disabled:opacity-40 text-white font-bold text-sm transition shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Video className="w-4 h-4 text-emerald-400" />
                  <span>Start Concept Call with {avatarName}</span>
                </button>
                <p className="text-[10px] text-center text-stone-400">
                  Real-time 3D video room with Indian English (en-IN) voice sync
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Summary Modal */}
        {showSummaryModal && (
          <div className="fixed inset-0 z-50 bg-stone-950/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="max-w-md w-full bg-white rounded-3xl p-6 sm:p-7 shadow-2xl border border-stone-200 space-y-5 animate-in fade-in duration-200">
              <div className="text-center space-y-2">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center border border-indigo-100 shadow-xs">
                  <Award className="w-7 h-7 text-indigo-600" />
                </div>
                <h3 className="text-xl font-bold text-stone-900">Concept Session Summary</h3>
                <p className="text-xs text-stone-500">
                  Here is how your discussion went on <strong className="text-stone-800">{noteMetadata?.subject || 'your notes'}</strong>!
                </p>
              </div>

              {isGeneratingSummary ? (
                <div className="py-8 text-center space-y-2">
                  <Loader2 className="w-7 h-7 text-indigo-600 animate-spin mx-auto" />
                  <p className="text-xs text-stone-600 font-medium">Generating your score and framing tips...</p>
                </div>
              ) : summaryData ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200/80">
                    <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">
                      Session Recap • {summaryData.questionsAnswered ?? 0} Question(s) Discussed
                    </p>
                    <p className="text-xs text-stone-700 mt-1 leading-relaxed">{summaryData.overallFeedback}</p>
                  </div>

                  {summaryData.keywordsToRemember && summaryData.keywordsToRemember.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-stone-600 uppercase tracking-wider">
                        Key Terms to Review:
                      </p>
                      <ul className="space-y-1">
                        {summaryData.keywordsToRemember.map((item, idx) => (
                          <li key={idx} className="text-xs text-stone-700 flex items-start gap-1.5">
                            <span className="text-indigo-600 font-bold">•</span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {summaryData.framingTips && summaryData.framingTips.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-stone-600 uppercase tracking-wider">
                        Answer Framing Polish:
                      </p>
                      <ul className="space-y-1">
                        {summaryData.framingTips.map((tip, idx) => (
                          <li key={idx} className="text-xs text-stone-700 flex items-start gap-1.5">
                            <span className="text-amber-600 font-bold">💡</span>
                            <span>{tip}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <button
                    onClick={() => setShowSummaryModal(false)}
                    className="w-full py-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition shadow-xs mt-2 cursor-pointer"
                  >
                    Done & Review Notes
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // VIEW 2: ACTIVE 3D VIDEO CALL ROOM (Google Meet Style)
  // ==========================================
  return (
    <div
      className={`relative flex flex-col bg-stone-950 text-white rounded-3xl overflow-hidden border border-stone-800 shadow-2xl transition-all ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none' : 'h-[85vh] my-2'
      }`}
    >
      {/* Top Header Bar */}
      <div className="h-14 px-4 sm:px-6 bg-stone-900/90 backdrop-blur-md border-b border-stone-800/80 flex items-center justify-between shrink-0 z-20">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-stone-800/80 border border-stone-700/80 px-3 py-1.5 rounded-full text-xs font-semibold text-stone-200">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>{formatTime(callDuration)}</span>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-xs text-stone-300 bg-stone-800/50 border border-stone-700/50 px-3 py-1 rounded-full">
            <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
            <span className="font-semibold text-white truncate max-w-[160px]">{noteMetadata?.subject || 'Study Notes'}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowCaptions(!showCaptions)}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
              showCaptions
                ? 'bg-amber-400 text-stone-950 border-amber-400 shadow-xs'
                : 'bg-stone-800 hover:bg-stone-700 text-stone-400 border-stone-700 hover:text-white'
            }`}
            title={showCaptions ? 'Hide Subtitles' : 'Show Subtitles'}
          >
            <span>CC</span>
            <span className="text-[10px] hidden sm:inline">{showCaptions ? 'ON' : 'OFF'}</span>
          </button>

          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-2 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-300 hover:text-white transition cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            onClick={handleEndCall}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            <span>End Call</span>
          </button>
        </div>
      </div>

      {/* Main Video Call Area */}
      <div className="flex-1 p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4 relative overflow-hidden bg-stone-900/60">
        {/* Missing Keywords & Sentence Framing Banner */}
        {activeKeywordHelp && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 max-w-lg w-[90%] bg-amber-400 text-stone-950 px-4 py-2.5 rounded-2xl shadow-2xl border border-amber-300 flex items-start gap-3 animate-in fade-in slide-in-from-top-3 duration-200">
            <div className="p-1.5 rounded-xl bg-amber-500/80 text-stone-950 shrink-0 mt-0.5">
              <Sparkles className="w-4 h-4 fill-stone-950" />
            </div>
            <div className="flex-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-extrabold tracking-wide uppercase text-[10px] text-stone-900">
                  Mentor Keyword Guidance 💡
                </span>
                <button
                  onClick={() => setActiveKeywordHelp(null)}
                  className="text-stone-800 hover:text-stone-950 font-bold ml-2 text-xs cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <p className="mt-0.5 text-stone-950 font-medium leading-relaxed">
                {activeKeywordHelp}
              </p>
            </div>
          </div>
        )}

        {/* TILE 1: Left Screen (3D TALKING AVATAR ANANYA / ROHAN) */}
        <div className="relative rounded-3xl overflow-hidden bg-stone-900 border-2 border-stone-800 flex items-center justify-center shadow-lg group">
          <div className="absolute inset-0 z-0 w-full h-full">
            <MemoizedAvatarView
              avatarRef={avatarRef}
              avatarUrl={avatarUrl}
            />
          </div>

          <div className="absolute top-4 left-4 z-20 flex items-center gap-2">
            <div className="flex items-center gap-2 bg-stone-950/75 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-stone-700/60 text-xs pointer-events-none">
              <span className={`w-2.5 h-2.5 rounded-full ${
                isAiSpeaking ? 'bg-amber-400 animate-ping' :
                isAiThinking ? 'bg-indigo-400 animate-pulse' :
                isUserSpeaking ? 'bg-sky-400 animate-pulse' : 'bg-emerald-400'
              }`} />
              <span className="font-semibold text-stone-200">
                {isAiSpeaking
                  ? `${avatarName} is explaining...`
                  : isAiThinking
                  ? `${avatarName} is reviewing...`
                  : `Listening to you...`}
              </span>
            </div>

            {isAiSpeaking && (
              <button
                onClick={stopAllSpeech}
                className="bg-amber-400 hover:bg-amber-300 text-stone-950 px-3 py-1.5 rounded-full text-xs font-bold shadow-lg transition cursor-pointer"
              >
                ✋ {avatarName}, listen to me
              </button>
            )}
          </div>

          <div className="absolute bottom-4 left-4 z-20 flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-stone-950/80 backdrop-blur-md text-stone-300 text-xs font-semibold border border-stone-700/60">
              {avatarName} • Academic Mentor
            </span>
          </div>
        </div>

        {/* TILE 2: Right Screen (USER WEBCAM STREAM) */}
        <div className="relative rounded-3xl overflow-hidden bg-stone-900 border-2 border-stone-800 flex items-center justify-center shadow-lg">
          {isVideoOn ? (
            <video
              ref={userVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover -scale-x-100"
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 text-stone-500">
              <div className="w-16 h-16 rounded-full bg-stone-800 flex items-center justify-center">
                <VideoOff className="w-7 h-7 text-stone-400" />
              </div>
              <p className="text-xs font-semibold">Camera is off</p>
            </div>
          )}

          <div className="absolute top-4 right-4 z-20">
            <div className="flex items-center gap-1.5 bg-stone-950/75 backdrop-blur-md px-3 py-1 rounded-full border border-stone-700/60 text-xs">
              {isMicOn ? (
                <>
                  <span className={`w-2 h-2 rounded-full ${isUserSpeaking ? 'bg-emerald-400 animate-ping' : 'bg-emerald-400'}`} />
                  <span className="text-stone-300 font-medium">Mic Active (en-IN)</span>
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  <span className="text-rose-400 font-medium">Mic Muted</span>
                </>
              )}
            </div>
          </div>

          <div className="absolute bottom-4 left-4 z-20 flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-stone-950/80 backdrop-blur-md text-stone-300 text-xs font-semibold border border-stone-700/60 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>You (Dakshita)</span>
            </span>
          </div>
        </div>
      </div>

      {/* LIVE CAPTIONS DOCK (Shows real-time hearing preview OR AI/user captions!) */}
      {showCaptions && (
        <div className="px-4 py-2.5 bg-stone-950/95 border-t border-stone-800/80 flex items-center justify-center text-center shrink-0 z-20 min-h-[50px]">
          <p className={`text-xs sm:text-sm font-medium leading-relaxed max-w-3xl truncate ${
            userTranscriptPreview ? 'text-amber-300' : 'text-stone-200'
          }`}>
            {userTranscriptPreview
              ? `Hearing you: "${userTranscriptPreview}"`
              : aiCaption || userCaption || `Speak naturally into your mic — ${avatarName} is listening!`}
          </p>
        </div>
      )}

      {/* BOTTOM CONTROL DOCK */}
      <div className="h-16 px-4 sm:px-8 bg-stone-900 border-t border-stone-800/90 flex items-center justify-between shrink-0 z-20 gap-3">
        <button
          onClick={() => handleUserAnswer('', true)}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-bold transition shadow-xs cursor-pointer"
          title="Click if you don't know the answer or want missing keywords"
        >
          <HelpCircle className="w-4 h-4 text-stone-950" />
          <span className="hidden sm:inline">✋ I'm Stuck / Missing Keywords?</span>
          <span className="sm:hidden">Help</span>
        </button>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => {
              const next = !isMicOn;
              setIsMicOn(next);
              isMicOnRef.current = next;
              if (next) startListening();
              else stopListening();
            }}
            className={`p-3 rounded-2xl border transition shadow-xs cursor-pointer ${
              isMicOn
                ? 'bg-stone-800 hover:bg-stone-700 text-white border-stone-700'
                : 'bg-rose-600 hover:bg-rose-500 text-white border-rose-500'
            }`}
            title={isMicOn ? 'Mute Microphone' : 'Unmute Microphone'}
          >
            {isMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          </button>

          <button
            onClick={() => {
              const next = !isVideoOn;
              setIsVideoOn(next);
              if (mediaStreamRef.current) {
                mediaStreamRef.current.getVideoTracks().forEach((t) => (t.enabled = next));
              }
            }}
            className={`p-3 rounded-2xl border transition shadow-xs cursor-pointer ${
              isVideoOn
                ? 'bg-stone-800 hover:bg-stone-700 text-white border-stone-700'
                : 'bg-rose-600 hover:bg-rose-500 text-white border-rose-500'
            }`}
            title={isVideoOn ? 'Turn Camera Off' : 'Turn Camera On'}
          >
            {isVideoOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
          </button>
        </div>

        <div className="flex items-center gap-1.5 max-w-xs w-full hidden md:flex">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && inputText.trim()) {
                handleUserAnswer(inputText.trim());
              }
            }}
            placeholder="Type your answer..."
            className="flex-1 bg-stone-800 border border-stone-700 text-xs px-3 py-2 rounded-xl text-white placeholder-stone-500 focus:outline-none focus:border-indigo-500"
          />
          <button
            onClick={() => {
              if (inputText.trim()) handleUserAnswer(inputText.trim());
            }}
            className="p-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
