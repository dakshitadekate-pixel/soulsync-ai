import React, { useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import {
  Users,
  Video,
  VideoOff,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Sparkles,
  MessageSquare,
  Plus,
  Trash2,
  Edit3,
  Check,
  X,
  Link as LinkIcon,
  Copy,
  Coffee,
  Scale,
  Lightbulb,
  UserPlus,
  Settings2,
  ArrowLeft,
  Maximize2,
  Minimize2,
  Captions
} from 'lucide-react';
import { TalkingAvatarView } from '@interviewflowai/talking-avatar/react';
import { logPracticeSession } from '../utils/growthTracker';

const API_BASE = 'http://localhost:5000';
const MAX_WEBGL_AVATARS = 4;

const AVATAR_PRESETS = [
  { id: 'maya-model', label: 'Maya 3D (Warm Bestie)', gender: 'female', avatarUrl: '/avatars/female.glb', badge: '👩' },
  { id: 'ananya-model', label: 'Ananya 3D (Smart Mentor)', gender: 'female', avatarUrl: '/avatars/mentor-female.glb', badge: '👩‍🏫' },
  { id: 'alex-model', label: 'Alex 3D (Formal Suit)', gender: 'male', avatarUrl: '/avatars/male.glb', badge: '👨' },
  { id: 'rohan-model', label: 'Rohan 3D (Glasses & Casual)', gender: 'male', avatarUrl: '/avatars/social-male2.glb', badge: '🧑' },
];

const COLOR_THEMES = [
  { name: 'Rose', text: 'text-rose-600', bg: 'bg-rose-50', border: 'border-rose-200', dot: 'bg-rose-500' },
  { name: 'Indigo', text: 'text-indigo-600', bg: 'bg-indigo-50', border: 'border-indigo-200', dot: 'bg-indigo-500' },
  { name: 'Violet', text: 'text-violet-600', bg: 'bg-violet-50', border: 'border-violet-200', dot: 'bg-violet-500' },
  { name: 'Amber', text: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-200', dot: 'bg-amber-500' },
  { name: 'Emerald', text: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200', dot: 'bg-emerald-500' },
];

const DEFAULT_SQUAD = [
  {
    id: 'maya',
    name: 'Maya',
    gender: 'female',
    avatarUrl: '/avatars/female.glb',
    badge: '👩',
    colorIdx: 0,
    personality: 'Warm, funny, supportive college best friend who hypes everyone up and cracks lighthearted jokes.'
  },
  {
    id: 'alex',
    name: 'Alex',
    gender: 'male',
    avatarUrl: '/avatars/male.glb',
    badge: '👨',
    colorIdx: 1,
    personality: 'Sharp, chill debater who asks curious "what if" questions and loves playful back-and-forth banter.'
  },
  {
    id: 'ananya',
    name: 'Ananya',
    gender: 'female',
    avatarUrl: '/avatars/mentor-female.glb',
    badge: '👩‍🏫',
    colorIdx: 2,
    personality: 'Thoughtful, structured thinker who connects ideas to real college life and always keeps things grounded.'
  },
  {
    id: 'rohan',
    name: 'Rohan',
    gender: 'male',
    avatarUrl: '/avatars/social-male2.glb',
    badge: '🧑',
    colorIdx: 3,
    personality: 'Relatable college senior who plays devil advocate in debates and adds practical street-smart takes.'
  },
  {
    id: 'kabir',
    name: 'Kabir',
    gender: 'male',
    avatarUrl: '/avatars/male.glb',
    badge: '🎧',
    colorIdx: 4,
    personality: 'Curious, enthusiastic friend who brings fresh tech and pop-culture angles into any chat.'
  }
];

const MODES = [
  {
    id: 'hangout',
    title: 'Casual Hangout',
    subtitle: 'Everyday college talks, canteen vibes, and chatting about your day',
    icon: Coffee,
    badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    presets: ['How everyone survived today’s lectures', 'Weekend canteen & movie plans', 'Funny college hostel stories']
  },
  {
    id: 'debate',
    title: 'Group Debate',
    subtitle: 'Lively back-and-forth arguments from opposite sides on any topic',
    icon: Scale,
    badgeBg: 'bg-amber-50 text-amber-700 border-amber-200',
    presets: ['Will AI create or replace fresher jobs?', 'Hostel life vs Living at home', '8 AM morning lectures should be optional']
  },
  {
    id: 'topic',
    title: 'Topic Discussion',
    subtitle: 'Focused brainstorming & sharing viewpoints on a chosen subject',
    icon: Lightbulb,
    badgeBg: 'bg-blue-50 text-blue-700 border-blue-200',
    presets: ['Overcoming stage fear in presentations', 'Best tech habits for college students', 'Balancing exams, coding, and friends']
  }
];

function cleanSpeechText(text) {
  if (!text) return '';
  return text
    .replace(/[\u{1F300}-\u{1F9FF}\u{1FA00}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B50}\u{200D}\u{FE0F}]/gu, '')
    .replace(/\*[^*]*\*/g, '')
    .replace(/\*\*/g, '')
    .replace(/^["']|["']$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isEchoOfAi(text, lastAiText, isSpeaking, speechEndTime) {
  if (!isSpeaking && Date.now() - speechEndTime > 450) return false;
  if (!text || !lastAiText) return false;
  const t = text.trim().toLowerCase().replace(/[.,!?;:"]/g, '');
  const a = lastAiText.trim().toLowerCase().replace(/[.,!?;:"]/g, '');
  if (t === a) return true;
  if (t.length > 5 && a.includes(t)) return true;
  if (a.length > 5 && t.includes(a)) return true;
  const wordsT = t.split(/\s+/).filter((w) => w.length > 2);
  if (wordsT.length >= 2) {
    const matched = wordsT.filter((w) => a.includes(w));
    if (matched.length / wordsT.length >= 0.65) return true;
  }
  return false;
}

function isValidUserSpeech(text) {
  if (!text) return false;
  const t = text.trim().toLowerCase();
  if (/[\u0900-\u097F]/.test(t)) return t.length >= 2;
  const shortValid = ['hi', 'hey', 'yes', 'no', 'ok', 'okay', 'sure', 'yep', 'nope', 'true'];
  if (shortValid.includes(t)) return true;
  if (t.length < 3) return false;
  if (/^(um|uh|eh|ah|shh|hmm|hm|m|a|the)$/i.test(t)) return false;
  return true;
}

async function safeParseJson(res) {
  const raw = await res.text();
  if (!raw || !raw.trim()) {
    throw new Error(`Empty response from server (HTTP ${res.status}). Check backend on port 5000.`);
  }
  return JSON.parse(raw);
}

const MemoizedGroupAvatar = React.memo(
  function MemoizedGroupAvatar({ memberId, avatarUrl, registerRef }) {
    return (
      <TalkingAvatarView
        ref={(el) => registerRef(memberId, el)}
        avatarUrl={avatarUrl}
        modelUrl="/viseme-model.bin"
        status="listening"
        className="w-full h-full"
      />
    );
  },
  (prev, next) => prev.memberId === next.memberId && prev.avatarUrl === next.avatarUrl
);

function RemoteVideoTile({ peer }) {
  const videoRef = useRef(null);
  useEffect(() => {
    if (videoRef.current && peer.stream) {
      videoRef.current.srcObject = peer.stream;
    }
  }, [peer.stream]);

  return (
    <div className="relative rounded-2xl overflow-hidden bg-stone-900 border-2 border-emerald-500/60 flex items-center justify-center min-h-[210px] shadow-lg">
      {peer.stream ? (
        <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
      ) : (
        <div className="flex flex-col items-center gap-2 text-stone-400">
          <div className="w-12 h-12 rounded-full bg-emerald-900/60 border border-emerald-500/40 flex items-center justify-center text-lg font-bold text-emerald-300">
            {(peer.name || 'G')[0].toUpperCase()}
          </div>
          <span className="text-xs font-medium">Connecting guest camera...</span>
        </div>
      )}
      <div className="absolute bottom-3 left-3 z-20 px-2.5 py-1 rounded-full bg-stone-950/80 backdrop-blur-md text-xs font-semibold text-emerald-300 border border-emerald-500/30">
        {peer.name} (Invited Friend)
      </div>
    </div>
  );
}

export default function SocialGroup({ onBack, setActiveTab }) {
  const urlRoomId = typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('socialRoom')
    : null;

  const [roomId] = useState(() => urlRoomId || `SOUL-${Math.random().toString(36).slice(2, 6).toUpperCase()}`);
  const [userName, setUserName] = useState(urlRoomId ? '' : 'Dakshita');
  const [hasEnteredName, setHasEnteredName] = useState(!urlRoomId);

  const [stage, setStage] = useState(urlRoomId ? 'chat' : 'setup');
  const [selectedMode, setSelectedMode] = useState('hangout');
  const [customTopic, setCustomTopic] = useState('');
  const [aiMembers, setAiMembers] = useState(DEFAULT_SQUAD);
  const [humanGuests, setHumanGuests] = useState([]);
  const [messages, setMessages] = useState([]);
  const [typingMember, setTypingMember] = useState('');
  const [inputText, setInputText] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [errorBanner, setErrorBanner] = useState(null);

  const [showSquadModal, setShowSquadModal] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState(null);
  const [memberForm, setMemberForm] = useState({
    name: '',
    personality: '',
    presetId: AVATAR_PRESETS[0].id
  });

  const [isMicOn, setIsMicOn] = useState(true);
  const [isVideoOn, setIsVideoOn] = useState(true);
  const [showInCallChat, setShowInCallChat] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [speakingMemberId, setSpeakingMemberId] = useState(null);
  const [isAiTurnActive, setIsAiTurnActive] = useState(false);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [userTranscriptPreview, setUserTranscriptPreview] = useState('');
  const [activeCaption, setActiveCaption] = useState('');
  const [remotePeers, setRemotePeers] = useState([]);

  const socketRef = useRef(null);
  const mySocketIdRef = useRef(null);
  const chatEndRef = useRef(null);
  const avatarRefsMap = useRef({});
  const userVideoRef = useRef(null);
  const localStreamRef = useRef(null);
  const peersRef = useRef({});
  const recognitionRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const restartTimerRef = useRef(null);
  const activeAudioRef = useRef(null);
  const turnTokenRef = useRef(0);

  const stageRef = useRef(stage);
  const isMicOnRef = useRef(isMicOn);
  const isAiSpeakingRef = useRef(false);
  const isAiTurnActiveRef = useRef(false);
  const lastAiSpeechRef = useRef('');
  const lastAiSpeechEndTimeRef = useRef(0);
  const lastSentMessageRef = useRef('');
  const accumulatedSpeechRef = useRef('');
  const startListeningRef = useRef(null);
  const messagesRef = useRef(messages);
  const sharedMemoryRef = useRef([]);
  const aiMembersRef = useRef(aiMembers);
  const selectedModeRef = useRef(selectedMode);
  const customTopicRef = useRef(customTopic);
  const humanGuestsRef = useRef(humanGuests);

  useEffect(() => { stageRef.current = stage; }, [stage]);
  useEffect(() => { isMicOnRef.current = isMicOn; }, [isMicOn]);
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  useEffect(() => { aiMembersRef.current = aiMembers; }, [aiMembers]);
  useEffect(() => { selectedModeRef.current = selectedMode; }, [selectedMode]);
  useEffect(() => { customTopicRef.current = customTopic; }, [customTopic]);
  useEffect(() => { humanGuestsRef.current = humanGuests; }, [humanGuests]);

  const registerAvatarRef = useCallback((id, el) => {
    if (el) avatarRefsMap.current[id] = el;
    else delete avatarRefsMap.current[id];
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typingMember, stage]);

  useEffect(() => {
    if (!hasEnteredName) return;

    const socket = io(API_BASE, { transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      mySocketIdRef.current = socket.id;
      socket.emit('social:join', {
        roomId,
        userName: userName || 'Dakshita',
        initialConfig: {
          mode: selectedModeRef.current,
          topic: customTopicRef.current,
          aiMembers: aiMembersRef.current,
          messages: messagesRef.current
        }
      });
    });

    socket.on('social:roomState', (state) => {
      if (state.mode) setSelectedMode(state.mode);
      if (state.topic !== undefined) setCustomTopic(state.topic);
      if (Array.isArray(state.aiMembers) && state.aiMembers.length > 0) setAiMembers(state.aiMembers);
      if (Array.isArray(state.messages) && state.messages.length > 0) setMessages(state.messages);
      if (Array.isArray(state.humans)) setHumanGuests(state.humans);
    });

    socket.on('social:configUpdated', ({ mode, topic, aiMembers: updatedSquad }) => {
      if (mode) setSelectedMode(mode);
      if (topic !== undefined) setCustomTopic(topic);
      if (Array.isArray(updatedSquad)) setAiMembers(updatedSquad);
    });

    socket.on('social:newMessage', (msg) => {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    });

    socket.on('social:typing', ({ memberName, isTyping }) => {
      setTypingMember(isTyping ? memberName : '');
    });

    socket.on('social:humansUpdated', (humans) => {
      setHumanGuests(humans);
    });

    socket.on('webrtc:signal', async ({ fromSocketId, fromName, signal }) => {
      try {
        let pc = peersRef.current[fromSocketId];
        if (!pc) pc = createPeerConnection(fromSocketId, fromName, false);
        if (signal.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          if (signal.sdp.type === 'offer') {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            socket.emit('webrtc:signal', { roomId, targetSocketId: fromSocketId, signal: { sdp: pc.localDescription } });
          }
        } else if (signal.candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
        }
      } catch (err) {
        console.warn('WebRTC signal error:', err.message);
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [hasEnteredName, roomId, userName]);

  const createPeerConnection = useCallback((remoteSocketId, remoteName, isInitiator) => {
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    peersRef.current[remoteSocketId] = pc;

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => pc.addTrack(track, localStreamRef.current));
    }

    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current) {
        socketRef.current.emit('webrtc:signal', {
          roomId,
          targetSocketId: remoteSocketId,
          signal: { candidate: event.candidate }
        });
      }
    };

    pc.ontrack = (event) => {
      const [remoteStream] = event.streams;
      setRemotePeers((prev) => {
        const exists = prev.some((p) => p.socketId === remoteSocketId);
        if (exists) return prev.map((p) => (p.socketId === remoteSocketId ? { ...p, stream: remoteStream } : p));
        return [...prev, { socketId: remoteSocketId, name: remoteName || 'Guest', stream: remoteStream }];
      });
    };

    if (isInitiator) {
      pc.onnegotiationneeded = async () => {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socketRef.current?.emit('webrtc:signal', {
            roomId,
            targetSocketId: remoteSocketId,
            signal: { sdp: pc.localDescription }
          });
        } catch (e) { }
      };
    }

    return pc;
  }, [roomId]);

  useEffect(() => {
    if (stage !== 'video' || !mySocketIdRef.current) return;
    const otherVideoHumans = humanGuests.filter((h) => h.inVideoCall && h.socketId !== mySocketIdRef.current);
    otherVideoHumans.forEach((guest) => {
      if (!peersRef.current[guest.socketId] && mySocketIdRef.current < guest.socketId) {
        createPeerConnection(guest.socketId, guest.name, true);
      }
    });
    setRemotePeers((prev) => prev.filter((p) => otherVideoHumans.some((g) => g.socketId === p.socketId)));
  }, [humanGuests, stage, createPeerConnection]);

  const stopListening = useCallback(() => {
    if (restartTimerRef.current) { clearTimeout(restartTimerRef.current); restartTimerRef.current = null; }
    if (silenceTimerRef.current) { clearTimeout(silenceTimerRef.current); silenceTimerRef.current = null; }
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

  const stopAllSpeech = useCallback(() => {
    turnTokenRef.current += 1;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    if (activeAudioRef.current) { activeAudioRef.current.pause(); activeAudioRef.current = null; }
    Object.values(avatarRefsMap.current).forEach((av) => {
      try { av?.stopSpeaking?.(); } catch (e) { }
    });
    isAiSpeakingRef.current = false;
    isAiTurnActiveRef.current = false;
    setIsAiTurnActive(false);
    setSpeakingMemberId(null);
    lastAiSpeechEndTimeRef.current = Date.now();
  }, []);

  useEffect(() => {
    return () => {
      stageRef.current = 'setup';
      turnTokenRef.current += 1;
      stopAllSpeech();
      stopListening();
      if (localStreamRef.current) localStreamRef.current.getTracks().forEach((t) => t.stop());
      Object.values(peersRef.current).forEach((pc) => pc.close());
    };
  }, [stopAllSpeech, stopListening]);

  const speakSingleMemberLine = useCallback(async (member, rawText, localTurnToken) => {
    if (stageRef.current !== 'video' || turnTokenRef.current !== localTurnToken) return;
    const clean = cleanSpeechText(rawText);
    if (!clean) return;

    lastAiSpeechRef.current = clean;
    isAiSpeakingRef.current = true;
    setSpeakingMemberId(member.id);
    setActiveCaption(`${member.name}: "${clean}"`);
    stopListening();

    const ttsUrl = `${API_BASE}/api/tts?text=${encodeURIComponent(clean)}&lang=en&gender=${member.gender || 'female'}&voice=${encodeURIComponent(member.id || '')}`;

    try {
      const res = await fetch(ttsUrl);
      if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
      const audioBuffer = await res.arrayBuffer();
      if (stageRef.current !== 'video' || turnTokenRef.current !== localTurnToken) return;

      const targetAvatar = avatarRefsMap.current[member.id];
      if (targetAvatar && typeof targetAvatar.speak === 'function') {
        if (targetAvatar.ready) {
          try { await targetAvatar.ready; } catch (e) { }
        }
        const maxMs = Math.max(4000, clean.split(/\s+/).length * 700 + 3000);
        await Promise.race([
          targetAvatar.speak(audioBuffer),
          new Promise((resolve) => setTimeout(resolve, maxMs))
        ]);
      } else {
        const blobUrl = URL.createObjectURL(new Blob([audioBuffer], { type: 'audio/mpeg' }));
        const audio = new Audio(blobUrl);
        activeAudioRef.current = audio;
        await new Promise((resolve) => {
          audio.onended = () => { URL.revokeObjectURL(blobUrl); resolve(); };
          audio.onerror = () => { URL.revokeObjectURL(blobUrl); resolve(); };
          audio.play().catch(resolve);
        });
      }
    } catch (e) {
      if ('speechSynthesis' in window && stageRef.current === 'video' && turnTokenRef.current === localTurnToken) {
        await new Promise((resolve) => {
          const u = new SpeechSynthesisUtterance(clean);
          u.lang = 'en-IN';
          const indianVoice = window.speechSynthesis.getVoices().find((v) => {
            const n = v.name.toLowerCase();
            const indian = v.lang.toLowerCase().startsWith('en-in') || n.includes('heera') || n.includes('kavya') || n.includes('neerja') || n.includes('prabhat') || n.includes('ravi');
            const genderMatch = member.gender === 'male'
              ? (n.includes('prabhat') || n.includes('ravi') || n.includes('male'))
              : (n.includes('heera') || n.includes('kavya') || n.includes('neerja') || n.includes('female'));
            return indian && genderMatch;
          });
          if (indianVoice) u.voice = indianVoice;
          u.pitch = member.gender === 'male' ? 0.92 : 1.12;
          u.onend = resolve;
          u.onerror = resolve;
          window.speechSynthesis.speak(u);
        });
      }
    } finally {
      activeAudioRef.current = null;
      isAiSpeakingRef.current = false;
      lastAiSpeechEndTimeRef.current = Date.now();
    }
  }, [stopListening]);

  const startListening = useCallback(() => {
    if (stageRef.current !== 'video' || !isMicOnRef.current || isAiSpeakingRef.current || isAiTurnActiveRef.current) return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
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
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-IN';

      rec.onresult = (event) => {
        if (isAiSpeakingRef.current || isAiTurnActiveRef.current) {
          setUserTranscriptPreview('');
          return;
        }
        let interim = '';
        let newlyFinal = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) newlyFinal += event.results[i][0].transcript + ' ';
          else interim += event.results[i][0].transcript;
        }
        if (newlyFinal) {
          accumulatedSpeechRef.current = (accumulatedSpeechRef.current ? accumulatedSpeechRef.current + ' ' : '') + newlyFinal.trim();
        }
        const activeSentence = (accumulatedSpeechRef.current + (interim ? ' ' + interim : '')).trim();

        if (isEchoOfAi(activeSentence, lastAiSpeechRef.current, isAiSpeakingRef.current, lastAiSpeechEndTimeRef.current)) {
          setUserTranscriptPreview('');
          return;
        }
        if (activeSentence) {
          setUserTranscriptPreview(activeSentence);
          setIsUserSpeaking(true);
        }

        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        if (isValidUserSpeech(activeSentence)) {
          silenceTimerRef.current = setTimeout(() => {
            if (!isAiSpeakingRef.current && !isAiTurnActiveRef.current && Date.now() - lastAiSpeechEndTimeRef.current >= 300) {
              const sentence = activeSentence.trim();
              if (sentence && sentence !== lastSentMessageRef.current) {
                lastSentMessageRef.current = sentence;
                accumulatedSpeechRef.current = '';
                setUserTranscriptPreview('');
                setIsUserSpeaking(false);
                handleSendMessage(sentence);
              }
            }
          }, 1100);
        }
      };

      rec.onerror = (e) => {
        setIsUserSpeaking(false);
        if (e?.error === 'not-allowed') return;
        if (stageRef.current === 'video' && isMicOnRef.current && !isAiSpeakingRef.current && !isAiTurnActiveRef.current) {
          restartTimerRef.current = setTimeout(() => startListening(), 450);
        }
      };

      rec.onend = () => {
        setIsUserSpeaking(false);
        if (stageRef.current === 'video' && isMicOnRef.current && !isAiSpeakingRef.current && !isAiTurnActiveRef.current) {
          restartTimerRef.current = setTimeout(() => startListening(), 200);
        }
      };

      rec.start();
      recognitionRef.current = rec;
    } catch (e) { }
  }, []);

  useEffect(() => { startListeningRef.current = startListening; }, [startListening]);

  useEffect(() => {
    const watchdog = setInterval(() => {
      if (stageRef.current === 'video' && isMicOnRef.current && !isAiSpeakingRef.current && !isAiTurnActiveRef.current && !recognitionRef.current) {
        startListeningRef.current?.();
      }
    }, 2500);
    return () => clearInterval(watchdog);
  }, []);

  useEffect(() => {
    if (stage === 'video' && isMicOn) startListening();
    else stopListening();
    return () => stopListening();
  }, [stage, isMicOn, startListening, stopListening]);

  useEffect(() => {
    async function setupCamera() {
      if (stage === 'video' && isVideoOn) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
          localStreamRef.current = stream;
          if (userVideoRef.current) userVideoRef.current.srcObject = stream;
          socketRef.current?.emit('social:videoStatus', { roomId, inVideoCall: true });
        } catch (err) {
          try {
            const fallback = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            localStreamRef.current = fallback;
            if (userVideoRef.current) userVideoRef.current.srcObject = fallback;
            socketRef.current?.emit('social:videoStatus', { roomId, inVideoCall: true });
          } catch (e) {
            setIsVideoOn(false);
          }
        }
      } else {
        if (localStreamRef.current) {
          localStreamRef.current.getTracks().forEach((t) => t.stop());
          localStreamRef.current = null;
        }
        if (stage !== 'video') {
          socketRef.current?.emit('social:videoStatus', { roomId, inVideoCall: false });
          Object.values(peersRef.current).forEach((pc) => pc.close());
          peersRef.current = {};
          setRemotePeers([]);
        }
      }
    }
    setupCamera();
  }, [stage, isVideoOn, roomId]);

  const pushMessage = useCallback((msg, isVoiceCallTurn = false) => {
    // Always preserve ongoing conversational context (both text & voice) in sharedMemoryRef!
    sharedMemoryRef.current = [...sharedMemoryRef.current, { senderName: msg.senderName, text: msg.text }].slice(-20);

    // Only show typed messages in the WhatsApp Chat feed (do NOT clutter chat with spoken video call transcripts!)
    if (!isVoiceCallTurn) {
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        const next = [...prev, msg];
        messagesRef.current = next;
        return next;
      });
      socketRef.current?.emit('social:postMessage', { roomId, message: msg });
    }
  }, [roomId]);

  const runAiSquadTurn = useCallback(async (triggerMessage, isOpening = false, isVoiceOrigin = false) => {
    stopAllSpeech();
    const localToken = ++turnTokenRef.current;
    isAiTurnActiveRef.current = true;
    setIsAiTurnActive(true);
    setErrorBanner(null);

    try {
      const currentSquad = aiMembersRef.current;
      const res = await fetch(`${API_BASE}/api/social/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: triggerMessage,
          senderName: userName || 'Dakshita',
          mode: selectedModeRef.current,
          topic: customTopicRef.current,
          aiMembers: currentSquad,
          history: sharedMemoryRef.current.slice(-14),
          isOpening,
          humanNames: humanGuestsRef.current.map((h) => h.name)
        })
      });

      const data = await safeParseJson(res);
      if (turnTokenRef.current !== localToken) return;

      const replies = data.replies || [];

      for (let i = 0; i < replies.length; i++) {
        if (turnTokenRef.current !== localToken) break;
        const r = replies[i];
        const memberObj = currentSquad.find((m) => m.id === r.memberId) || currentSquad[0];

        if (stageRef.current === 'chat') {
          if (i > 0) {
            setTypingMember('');
            socketRef.current?.emit('social:typing', { roomId, memberName: '', isTyping: false });
            await new Promise((resolve) => setTimeout(resolve, 450));
            if (turnTokenRef.current !== localToken) break;
          }
          setTypingMember(memberObj.name);
          socketRef.current?.emit('social:typing', { roomId, memberName: memberObj.name, isTyping: true });
          await new Promise((resolve) => setTimeout(resolve, 1450));
          if (turnTokenRef.current !== localToken) break;
        }

        const aiMsg = {
          id: `${Date.now()}-${i}-${memberObj.id}`,
          senderType: 'ai',
          senderId: memberObj.id,
          senderName: memberObj.name,
          badge: memberObj.badge,
          colorIdx: memberObj.colorIdx ?? 0,
          text: r.text,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };

        pushMessage(aiMsg, isVoiceOrigin || stageRef.current === 'video');
        setTypingMember('');
        socketRef.current?.emit('social:typing', { roomId, memberName: memberObj.name, isTyping: false });

        if (stageRef.current === 'video') {
          await speakSingleMemberLine(memberObj, r.text, localToken);
        }
      }
    } catch (err) {
      setErrorBanner(
        err.message === 'Failed to fetch' || err.name === 'TypeError'
          ? 'Backend server on port 5000 is not running. Start it with: cd server ; node index.js'
          : err.message
      );
    } finally {
      setTypingMember('');
      socketRef.current?.emit('social:typing', { roomId, memberName: '', isTyping: false });
      if (turnTokenRef.current === localToken) {
        isAiTurnActiveRef.current = false;
        setIsAiTurnActive(false);
        setSpeakingMemberId(null);
        lastAiSpeechRef.current = '';
        lastAiSpeechEndTimeRef.current = Date.now();
        if (stageRef.current === 'video' && isMicOnRef.current) {
          setTimeout(() => startListeningRef.current?.(), 120);
        }
      }
    }
  }, [roomId, userName, pushMessage, speakSingleMemberLine, stopAllSpeech]);

  const handleSendMessage = async (voiceText = null) => {
    const raw = voiceText !== null ? voiceText : inputText;
    const text = raw?.trim();
    if (!text) return;

    const isVoiceOrigin = voiceText !== null;
    if (!isVoiceOrigin) setInputText('');

    const humanMsg = {
      id: `${Date.now()}-human-${Math.random().toString(36).slice(2, 6)}`,
      senderType: 'human',
      senderId: mySocketIdRef.current || 'me',
      senderName: userName || 'Dakshita',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    pushMessage(humanMsg, isVoiceOrigin);
    logPracticeSession('social');
    if (stageRef.current === 'video') {
      setActiveCaption(`${userName || 'You'}: "${text}"`);
    }

    await runAiSquadTurn(text, false, isVoiceOrigin);
  };

  const handleStartGroupSession = async (modeId) => {
    setSelectedMode(modeId);
    selectedModeRef.current = modeId;
    setStage('chat');
    stageRef.current = 'chat';

    socketRef.current?.emit('social:updateConfig', {
      roomId,
      mode: modeId,
      topic: customTopicRef.current,
      aiMembers: aiMembersRef.current
    });

    if (messagesRef.current.length === 0) {
      await runAiSquadTurn('', true);
    }
  };

  const handleEnterVideoCall = async () => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        await ctx.resume();
      }
    } catch (e) { }

    setStage('video');
    stageRef.current = 'video';
    socketRef.current?.emit('social:videoStatus', { roomId, inVideoCall: true });

    const latestAiMsg = [...messagesRef.current].reverse().find((m) => m.senderType === 'ai');
    if (latestAiMsg) {
      setActiveCaption(`${latestAiMsg.senderName}: "${latestAiMsg.text}"`);
    } else {
      await runAiSquadTurn('', true);
    }
  };

  const handleBackToChat = () => {
    stopAllSpeech();
    stopListening();
    setStage('chat');
    stageRef.current = 'chat';
  };

  const openAddMemberForm = () => {
    setEditingMemberId(null);
    setMemberForm({ name: '', personality: '', presetId: AVATAR_PRESETS[0].id });
  };

  const openEditMemberForm = (member) => {
    const preset = AVATAR_PRESETS.find((p) => p.avatarUrl === member.avatarUrl && p.gender === member.gender) || AVATAR_PRESETS[0];
    setEditingMemberId(member.id);
    setMemberForm({ name: member.name, personality: member.personality, presetId: preset.id });
  };

  const handleSaveMember = (e) => {
    e.preventDefault();
    if (!memberForm.name.trim() || !memberForm.personality.trim()) return;
    const preset = AVATAR_PRESETS.find((p) => p.id === memberForm.presetId) || AVATAR_PRESETS[0];

    let nextSquad;
    if (editingMemberId) {
      nextSquad = aiMembers.map((m) =>
        m.id === editingMemberId
          ? { ...m, name: memberForm.name.trim(), personality: memberForm.personality.trim(), gender: preset.gender, avatarUrl: preset.avatarUrl, badge: preset.badge }
          : m
      );
    } else {
      nextSquad = [
        ...aiMembers,
        {
          id: `${memberForm.name.trim().toLowerCase().replace(/[^a-z0-9]/g, '')}-${Date.now().toString().slice(-3)}`,
          name: memberForm.name.trim(),
          personality: memberForm.personality.trim(),
          gender: preset.gender,
          avatarUrl: preset.avatarUrl,
          badge: preset.badge,
          colorIdx: aiMembers.length % COLOR_THEMES.length
        }
      ];
    }

    setAiMembers(nextSquad);
    aiMembersRef.current = nextSquad;
    socketRef.current?.emit('social:updateConfig', { roomId, aiMembers: nextSquad });
    setEditingMemberId(null);
    setMemberForm({ name: '', personality: '', presetId: AVATAR_PRESETS[0].id });
  };

  const handleRemoveMember = (id) => {
    if (aiMembers.length <= 2) return;
    const nextSquad = aiMembers.filter((m) => m.id !== id);
    setAiMembers(nextSquad);
    aiMembersRef.current = nextSquad;
    socketRef.current?.emit('social:updateConfig', { roomId, aiMembers: nextSquad });
  };

  const handleCopyInviteLink = () => {
    const inviteUrl = `${window.location.origin}${window.location.pathname}?socialRoom=${roomId}`;
    navigator.clipboard.writeText(inviteUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  if (!hasEnteredName) {
    return (
      <div className="max-w-md mx-auto my-12 p-7 bg-white border border-slate-200 rounded-3xl shadow-sm space-y-5 text-center">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
          <UserPlus className="w-7 h-7" />
        </div>
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
            Room Invite • {roomId}
          </span>
          <h2 className="text-xl font-bold text-slate-900 mt-3">Join the Social Group Room</h2>
          <p className="text-xs text-slate-500 mt-1">
            Enter your first name so your friends and AI companions know who is talking!
          </p>
        </div>
        <input
          type="text"
          value={userName}
          onChange={(e) => setUserName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && userName.trim() && setHasEnteredName(true)}
          placeholder="Your name (e.g. Sneha)"
          className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-emerald-600"
        />
        <button
          onClick={() => userName.trim() && setHasEnteredName(true)}
          disabled={!userName.trim()}
          className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-sm font-semibold transition cursor-pointer"
        >
          Join Group Chat
        </button>
      </div>
    );
  }

  const squadModal = showSquadModal && (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="max-w-2xl w-full bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-emerald-600" />
              <span>Customize Your AI Friend Squad ({aiMembers.length} Members)</span>
            </h3>
            <p className="text-xs text-slate-500">Add, edit, or remove friends anytime. Changes sync live with invited guests.</p>
          </div>
          <button onClick={() => setShowSquadModal(false)} className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="space-y-2.5">
            {aiMembers.map((member) => {
              const theme = COLOR_THEMES[member.colorIdx ?? 0] || COLOR_THEMES[0];
              return (
                <div key={member.id} className="p-3.5 rounded-2xl border border-slate-200 flex items-start justify-between gap-3 bg-slate-50/60">
                  <div className="flex items-start gap-3">
                    <div className={`w-10 h-10 rounded-xl ${theme.bg} border ${theme.border} flex items-center justify-center text-lg shrink-0`}>
                      {member.badge}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{member.name}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-500 font-medium">
                          {member.gender === 'male' ? 'Male Voice' : 'Female Voice'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{member.personality}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => openEditMemberForm(member)} className="p-1.5 rounded-lg hover:bg-white border border-transparent hover:border-slate-200 text-slate-500 hover:text-slate-900 cursor-pointer">
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {aiMembers.length > 2 && (
                      <button onClick={() => handleRemoveMember(member.id)} className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleSaveMember} className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                {editingMemberId ? 'Edit Friend Details' : '+ Add New AI Friend'}
              </h4>
              {editingMemberId && (
                <button type="button" onClick={openAddMemberForm} className="text-xs text-slate-500 underline cursor-pointer">
                  Cancel edit
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={memberForm.name}
                onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })}
                placeholder="Friend Name (e.g. Rhea or Arjun)"
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:border-emerald-600"
              />
              <select
                value={memberForm.presetId}
                onChange={(e) => setMemberForm({ ...memberForm, presetId: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:border-emerald-600"
              >
                {AVATAR_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>{p.badge} {p.label}</option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={memberForm.personality}
              onChange={(e) => setMemberForm({ ...memberForm, personality: e.target.value })}
              placeholder="Personality (e.g. Sarcastic meme lover who gives great advice)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:border-emerald-600"
            />
            <button
              type="submit"
              disabled={!memberForm.name.trim() || !memberForm.personality.trim()}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {editingMemberId ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{editingMemberId ? 'Save Changes' : 'Add Member to Group'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  if (stage === 'setup') {
    const activeModeObj = MODES.find((m) => m.id === selectedMode) || MODES[0];
    return (
      <div className="max-w-5xl mx-auto space-y-6 pb-16">
        {squadModal}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={() => { if (onBack) onBack(); else if (setActiveTab) setActiveTab('dashboard'); }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 text-xs font-semibold transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Overview</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyInviteLink}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-emerald-400 text-slate-700 text-xs font-semibold transition cursor-pointer shadow-xs"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <LinkIcon className="w-3.5 h-3.5 text-emerald-600" />}
              <span>{copiedLink ? 'Invite Link Copied!' : `Invite Real Friends (${roomId})`}</span>
            </button>

            <button
              onClick={() => setShowSquadModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition cursor-pointer shadow-xs"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Customize Squad ({aiMembers.length})</span>
            </button>
          </div>
        </div>

        <div className="rounded-3xl bg-gradient-to-br from-white via-emerald-50/40 to-blue-50/40 border border-slate-200/80 p-6 sm:p-7 shadow-xs space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
            <Users className="w-3.5 h-3.5" />
            <span>WhatsApp-Style Group Chat + Live 3D Group Video Call</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Social Group & <span className="text-emerald-600">Debate Arena</span>
          </h1>
          <p className="text-sm text-slate-500 max-w-2xl leading-relaxed">
            Pick the vibe for your squad, customize any AI companion, or invite real human friends into the exact same room. Switch from text chat to a live 3D Group Video Call anytime with full shared memory!
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-2">
            {aiMembers.map((m) => {
              const theme = COLOR_THEMES[m.colorIdx ?? 0] || COLOR_THEMES[0];
              return (
                <div key={m.id} className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-medium ${theme.bg} ${theme.border} ${theme.text}`}>
                  <span>{m.badge}</span>
                  <span>{m.name}</span>
                </div>
              );
            })}
            <button
              onClick={() => setShowSquadModal(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-dashed border-slate-300 text-xs text-slate-500 hover:border-blue-500 hover:text-blue-600 cursor-pointer"
            >
              <Plus className="w-3 h-3" /> Edit / Add
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {MODES.map((m) => {
            const Icon = m.icon;
            const isSelected = selectedMode === m.id;
            return (
              <div
                key={m.id}
                onClick={() => {
                  setSelectedMode(m.id);
                  if (!customTopic && m.id !== 'hangout') setCustomTopic(m.presets[0]);
                }}
                className={`p-5 rounded-3xl border cursor-pointer transition space-y-3 ${isSelected
                    ? 'bg-blue-600 border-blue-600 text-white shadow-md'
                    : 'bg-white border-slate-200 hover:border-blue-300 text-slate-800 shadow-xs'
                  }`}
              >
                <div className="flex items-center justify-between">
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center border ${isSelected ? 'bg-white/15 border-white/20 text-white' : m.badgeBg}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  {isSelected && (
                    <span className="text-[11px] font-bold text-white bg-white/20 px-2.5 py-0.5 rounded-full">
                      Selected
                    </span>
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold">{m.title}</h3>
                  <p className={`text-xs mt-1 leading-relaxed ${isSelected ? 'text-blue-100' : 'text-slate-500'}`}>
                    {m.subtitle}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-xs space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {selectedMode === 'hangout' ? 'Optional Conversation Starter' : `Choose ${activeModeObj.title} Subject`}
            </h3>
            <p className="text-xs text-slate-400">Pick a quick suggestion or type your own topic below</p>
          </div>

          <div className="flex flex-wrap gap-2">
            {activeModeObj.presets.map((preset) => (
              <button
                key={preset}
                onClick={() => setCustomTopic(preset)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${customTopic === preset
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-400'
                  }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <input
              type="text"
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder={selectedMode === 'hangout' ? 'e.g. Just finished an exhausting lab practical...' : 'Type your custom topic or debate statement...'}
              className="flex-1 px-4 py-3 rounded-2xl border border-slate-200 text-sm focus:outline-none focus:border-emerald-600"
            />
            <button
              onClick={() => handleStartGroupSession(selectedMode)}
              className="px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition cursor-pointer shrink-0"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Start WhatsApp Group Chat</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (stage === 'chat') {
    const activeModeObj = MODES.find((m) => m.id === selectedMode) || MODES[0];
    return (
      <div className="max-w-5xl mx-auto h-[84vh] flex flex-col bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden my-1">
        {squadModal}

        <div className="px-4 sm:px-6 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setStage('setup')}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer shrink-0"
              title="Change mode or topic"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0">
              <Users className="w-5 h-5" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold truncate">{activeModeObj.title} Squad</h2>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {aiMembers.length} AI + {Math.max(1, humanGuests.length)} Human
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {typingMember ? `✍️ ${typingMember} is typing...` : `${aiMembers.map((m) => m.name).join(', ')}${customTopic ? ` • ${customTopic}` : ''}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleCopyInviteLink}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold transition cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-emerald-400" />}
              <span>{copiedLink ? 'Copied!' : 'Invite'}</span>
            </button>

            <button
              onClick={() => setShowSquadModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold transition cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Squad</span>
            </button>

            <button
              onClick={handleEnterVideoCall}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm shadow-md transition cursor-pointer"
            >
              <Video className="w-4 h-4 fill-slate-950/20" />
              <span>Video Call</span>
            </button>
          </div>
        </div>

        <div className="px-4 py-2 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between gap-2 overflow-x-auto shrink-0">
          <div className="flex items-center gap-1.5">
            {MODES.map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  setSelectedMode(m.id);
                  selectedModeRef.current = m.id;
                  socketRef.current?.emit('social:updateConfig', { roomId, mode: m.id, topic: customTopic });
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition whitespace-nowrap cursor-pointer ${selectedMode === m.id ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300'
                  }`}
              >
                {m.title}
              </button>
            ))}
          </div>
          {humanGuests.length > 1 && (
            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 whitespace-nowrap">
              Live Guests: {humanGuests.map((h) => h.name).join(', ')}
            </span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3 bg-[#EFEAE2]/60">
          {errorBanner && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs text-center">
              {errorBanner}
            </div>
          )}

          {messages.map((msg) => {
            const isMe = msg.senderType === 'human' && msg.senderName === (userName || 'Dakshita');
            const theme = COLOR_THEMES[msg.colorIdx ?? 0] || COLOR_THEMES[0];

            return (
              <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 shadow-xs ${isMe
                      ? 'bg-[#D9FDD3] text-slate-900 rounded-tr-xs border border-emerald-200/80'
                      : msg.senderType === 'human'
                        ? 'bg-sky-50 text-slate-900 rounded-tl-xs border border-sky-200'
                        : 'bg-white text-slate-800 rounded-tl-xs border border-slate-200/80'
                    }`}
                >
                  {!isMe && (
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="text-xs">{msg.badge || '👤'}</span>
                      <span className={`text-[11px] font-bold ${msg.senderType === 'human' ? 'text-sky-700' : theme.text}`}>
                        {msg.senderName}
                      </span>
                    </div>
                  )}
                  <p className="text-xs sm:text-sm leading-relaxed">{msg.text}</p>
                  <div className="text-right mt-1">
                    <span className="text-[10px] text-slate-400">{msg.timestamp}</span>
                  </div>
                </div>
              </div>
            );
          })}

          {typingMember && (
            <div className="flex justify-start">
              <div className="bg-white border border-slate-200/80 rounded-2xl rounded-tl-xs px-4 py-2 shadow-xs flex items-center gap-2">
                <span className="text-xs font-semibold text-emerald-700">{typingMember} is typing</span>
                <span className="flex gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce delay-75" />
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce delay-150" />
                </span>
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        <div className="p-3 sm:p-4 bg-white border-t border-slate-200 flex items-center gap-2.5 shrink-0">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !isAiTurnActive && handleSendMessage()}
            placeholder={`Message ${aiMembers.slice(0, 3).map((m) => m.name).join(', ')}...`}
            className="flex-1 bg-slate-100 border border-slate-200 rounded-2xl px-4 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white transition"
          />
          <button
            onClick={() => handleSendMessage()}
            disabled={!inputText.trim() || isAiTurnActive}
            className="p-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white transition shadow-xs cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  const visible3DAvatars = aiMembers.slice(0, MAX_WEBGL_AVATARS);
  const extraVoiceAiMembers = aiMembers.slice(MAX_WEBGL_AVATARS);

  return (
    <div
      className={`relative flex flex-col bg-stone-950 text-white rounded-3xl overflow-hidden border border-stone-800 shadow-2xl transition-all ${isFullscreen ? 'fixed inset-0 z-50 rounded-none' : 'h-[86vh] my-1'
        }`}
    >
      {squadModal}

      <div className="h-14 px-4 sm:px-6 bg-stone-900/95 border-b border-stone-800 flex items-center justify-between shrink-0 z-20">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-stone-800 border border-stone-700 px-3 py-1 rounded-full text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Group Video Call • {aiMembers.length + humanGuests.length} Active</span>
          </div>
          <span className="hidden md:inline-block text-xs text-stone-400 truncate max-w-[200px]">
            {MODES.find((m) => m.id === selectedMode)?.title}{customTopic ? `: ${customTopic}` : ''}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={handleCopyInviteLink} className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-xs font-semibold cursor-pointer">
            <LinkIcon className="w-3.5 h-3.5 text-emerald-400" />
            <span>{copiedLink ? 'Copied!' : 'Invite'}</span>
          </button>

          <button
            onClick={() => setShowInCallChat(!showInCallChat)}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1 cursor-pointer ${showInCallChat ? 'bg-emerald-500 text-stone-950 border-emerald-400' : 'bg-stone-800 hover:bg-stone-700 text-stone-300 border-stone-700'
              }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Chat ({messages.length})</span>
          </button>

          <button
            onClick={() => setShowCaptions(!showCaptions)}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1 cursor-pointer ${showCaptions ? 'bg-amber-400 text-stone-950 border-amber-400' : 'bg-stone-800 text-stone-400 border-stone-700'
              }`}
          >
            <Captions className="w-3.5 h-3.5" />
            <span>CC</span>
          </button>

          <button onClick={() => setIsFullscreen(!isFullscreen)} className="p-2 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-300 cursor-pointer">
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button onClick={handleBackToChat} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer">
            <PhoneOff className="w-3.5 h-3.5" />
            <span>Back to Chat</span>
          </button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1 p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 content-start">
          <div className={`relative rounded-2xl overflow-hidden bg-stone-900 border-2 min-h-[210px] flex items-center justify-center shadow-lg ${isUserSpeaking ? 'border-emerald-400 ring-2 ring-emerald-400/30' : 'border-stone-800'
            }`}>
            {isVideoOn ? (
              <video ref={userVideoRef} autoPlay playsInline muted className="w-full h-full object-cover -scale-x-100" />
            ) : (
              <div className="flex flex-col items-center gap-2 text-stone-500">
                <VideoOff className="w-7 h-7" />
                <span className="text-xs font-medium">Camera Off</span>
              </div>
            )}

            <div className="absolute top-3 right-3 z-20 px-2.5 py-1 rounded-full bg-stone-950/75 text-[11px] flex items-center gap-1.5 border border-stone-700/60">
              <span className={`w-2 h-2 rounded-full ${isMicOn ? 'bg-emerald-400' : 'bg-rose-500'}`} />
              <span>{isMicOn ? 'Mic ON (en-IN)' : 'Muted'}</span>
            </div>

            <div className="absolute bottom-3 left-3 z-20 px-2.5 py-1 rounded-full bg-stone-950/80 text-xs font-semibold border border-stone-700/60">
              You ({userName || 'Dakshita'})
            </div>
          </div>

          {remotePeers.map((peer) => (
            <RemoteVideoTile key={peer.socketId} peer={peer} />
          ))}

          {visible3DAvatars.map((member) => {
            const isSpeakingNow = speakingMemberId === member.id;
            return (
              <div
                key={member.id}
                className={`relative rounded-2xl overflow-hidden bg-stone-900 border-2 min-h-[210px] flex items-center justify-center shadow-lg transition-all ${isSpeakingNow ? 'border-amber-400 ring-2 ring-amber-400/40' : 'border-stone-800'
                  }`}
              >
                <div className="absolute inset-0 w-full h-full">
                  <MemoizedGroupAvatar memberId={member.id} avatarUrl={member.avatarUrl} registerRef={registerAvatarRef} />
                </div>

                {isSpeakingNow && (
                  <div className="absolute top-3 left-3 z-20 px-2.5 py-1 rounded-full bg-amber-400 text-stone-950 text-[11px] font-bold flex items-center gap-1.5 shadow-md">
                    <Sparkles className="w-3 h-3" />
                    <span>Speaking...</span>
                  </div>
                )}

                <div className="absolute bottom-3 left-3 z-20 px-2.5 py-1 rounded-full bg-stone-950/80 backdrop-blur-md text-xs font-semibold text-stone-200 border border-stone-700/60">
                  {member.badge} {member.name}
                </div>
              </div>
            );
          })}

          {extraVoiceAiMembers.map((member) => {
            const isSpeakingNow = speakingMemberId === member.id;
            return (
              <div
                key={member.id}
                className={`relative rounded-2xl overflow-hidden bg-gradient-to-br from-stone-900 to-stone-800 border-2 min-h-[210px] flex flex-col items-center justify-center gap-3 p-4 shadow-lg ${isSpeakingNow ? 'border-amber-400 ring-2 ring-amber-400/40' : 'border-stone-800'
                  }`}
              >
                <div className={`w-16 h-16 rounded-2xl bg-stone-800 border border-stone-700 flex items-center justify-center text-3xl ${isSpeakingNow ? 'animate-bounce border-amber-400' : ''
                  }`}>
                  {member.badge}
                </div>
                <div className="text-center">
                  <p className="text-sm font-bold text-white">{member.name}</p>
                  <p className="text-[11px] text-stone-400 mt-0.5 line-clamp-2 max-w-[180px]">{member.personality}</p>
                </div>
                {isSpeakingNow && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-stone-950 text-[10px] font-bold">
                    Speaking aloud...
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {showInCallChat && (
          <div className="w-80 bg-stone-900 border-l border-stone-800 flex flex-col shrink-0">
            <div className="px-4 py-3 border-b border-stone-800 flex items-center justify-between text-xs font-bold">
              <span>Live Group Context Chat</span>
              <button onClick={() => setShowInCallChat(false)} className="text-stone-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
              {messages.map((m) => (
                <div key={m.id} className="p-2.5 rounded-xl bg-stone-800/80 border border-stone-700/60">
                  <span className="font-bold text-emerald-400">{m.senderName}: </span>
                  <span className="text-stone-200">{m.text}</span>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
          </div>
        )}
      </div>

      {showCaptions && (
        <div className="px-4 py-2 bg-stone-950 border-t border-stone-800 text-center shrink-0">
          <p className={`text-xs sm:text-sm font-medium truncate max-w-4xl mx-auto ${userTranscriptPreview ? 'text-amber-300' : 'text-stone-200'}`}>
            {userTranscriptPreview ? `Hearing you: "${userTranscriptPreview}"` : activeCaption || `Speak naturally — your squad is listening!`}
          </p>
        </div>
      )}

      <div className="h-16 px-4 sm:px-8 bg-stone-900 border-t border-stone-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              const next = !isMicOn;
              setIsMicOn(next);
              isMicOnRef.current = next;
              if (next) startListening();
              else stopListening();
            }}
            className={`p-3 rounded-2xl border transition cursor-pointer ${isMicOn ? 'bg-stone-800 hover:bg-stone-700 border-stone-700' : 'bg-rose-600 border-rose-500'}`}
          >
            {isMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          </button>

          <button
            onClick={() => {
              const next = !isVideoOn;
              setIsVideoOn(next);
              if (localStreamRef.current) localStreamRef.current.getVideoTracks().forEach((t) => (t.enabled = next));
            }}
            className={`p-3 rounded-2xl border transition cursor-pointer ${isVideoOn ? 'bg-stone-800 hover:bg-stone-700 border-stone-700' : 'bg-rose-600 border-rose-500'}`}
          >
            {isVideoOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
          </button>

          {isAiTurnActive && (
            <button onClick={stopAllSpeech} className="px-3 py-2 rounded-xl bg-amber-400 text-stone-950 text-xs font-bold cursor-pointer">
              ✋ Pause Squad
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 max-w-sm w-full">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && inputText.trim() && handleSendMessage()}
            placeholder="Say or type something to the group..."
            className="flex-1 bg-stone-800 border border-stone-700 text-xs px-3.5 py-2.5 rounded-xl text-white placeholder-stone-500 focus:outline-none focus:border-emerald-500"
          />
          <button
            onClick={() => handleSendMessage()}
            disabled={!inputText.trim() || isAiTurnActive}
            className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
