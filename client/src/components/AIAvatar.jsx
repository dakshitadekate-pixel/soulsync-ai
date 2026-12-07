import React, { useRef, useState, useEffect, useCallback } from 'react';
import { TalkingAvatarView } from '@interviewflowai/talking-avatar/react';
import { AVATARS } from '@interviewflowai/talking-avatar';
import { Volume2, Square, Sparkles, RefreshCw, AlertCircle, Smile, Brain } from 'lucide-react';

/**
 * AIAvatar Component
 * 
 * Standalone 3D Talking Avatar powered by @interviewflowai/talking-avatar (MIT).
 * Renders an interactive 3D avatar with real-time Oculus viseme lip synchronization.
 */
export default function AIAvatar({ 
  avatarUrl = AVATARS.female,
  sampleAudioUrl = '/sample-audio.mp3',
  className = '',
  onSpeakingChange,
}) {
  const avatarRef = useRef(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [status, setStatus] = useState('listening'); // 'listening' | 'thinking'
  const [errorMessage, setErrorMessage] = useState(null);

  // Monitor avatar mounting and readiness
  useEffect(() => {
    let isMounted = true;

    // Check if avatar instance is attached to ref
    const checkReady = () => {
      if (avatarRef.current) {
        avatarRef.current.ready
          .then(() => {
            if (isMounted) {
              setIsLoaded(true);
              setErrorMessage(null);
            }
          })
          .catch((err) => {
            if (isMounted) {
              console.error('Talking avatar load error:', err);
              setErrorMessage(err.message || 'Failed to load 3D avatar model');
            }
          });
      }
    };

    // Small delay to allow ref assignment
    const timer = setTimeout(checkReady, 50);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      if (avatarRef.current) {
        try {
          avatarRef.current.stopSpeaking();
        } catch (e) {
          // ignore cleanup errors
        }
      }
    };
  }, [avatarUrl]);

  // Handle playing sample audio with viseme lip sync
  const handlePlaySample = useCallback(async () => {
    if (!avatarRef.current) return;

    try {
      setErrorMessage(null);
      setIsSpeaking(true);
      onSpeakingChange?.(true);

      // speak() accepts URL, ArrayBuffer, or Blob and handles viseme analysis before playback
      await avatarRef.current.speak(sampleAudioUrl);
    } catch (err) {
      console.error('Error during avatar speak():', err);
      setErrorMessage(err.message || 'Audio playback failed');
    } finally {
      setIsSpeaking(false);
      onSpeakingChange?.(false);
    }
  }, [sampleAudioUrl, onSpeakingChange]);

  // Handle stopping playback
  const handleStop = useCallback(() => {
    if (avatarRef.current) {
      try {
        avatarRef.current.stopSpeaking();
      } catch (err) {
        console.warn('Error stopping speech:', err);
      }
      setIsSpeaking(false);
      onSpeakingChange?.(false);
    }
  }, [onSpeakingChange]);

  // Toggle idle behavior between 'listening' and 'thinking'
  const handleToggleStatus = () => {
    const nextStatus = status === 'listening' ? 'thinking' : 'listening';
    setStatus(nextStatus);
    if (avatarRef.current) {
      avatarRef.current.setStatus(nextStatus);
    }
  };

  const handleAvatarError = (err) => {
    console.error('TalkingAvatarView error callback:', err);
    setErrorMessage(err?.message || 'Avatar renderer error');
  };

  return (
    <div className={`relative w-full h-full min-h-[380px] bg-stone-900 rounded-3xl overflow-hidden border border-stone-800 shadow-xl flex flex-col justify-between ${className}`}>
      {/* 3D WebGL Canvas Layer */}
      <div className="absolute inset-0 z-0">
        <TalkingAvatarView
          ref={avatarRef}
          avatarUrl={avatarUrl}
          status={status}
          onError={handleAvatarError}
          className="w-full h-full"
        />
      </div>

      {/* Loading Overlay */}
      {!isLoaded && !errorMessage && (
        <div className="absolute inset-0 z-10 bg-stone-950/80 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center space-y-3">
          <RefreshCw className="w-8 h-8 text-amber-400 animate-spin" />
          <div>
            <h4 className="text-sm font-bold text-white">Loading 3D Talking Avatar</h4>
            <p className="text-xs text-stone-400 mt-1 max-w-xs">
              Initializing WebGL renderer, Rocketbox viseme morph targets, and facial meshes...
            </p>
          </div>
        </div>
      )}

      {/* Error Banner */}
      {errorMessage && (
        <div className="absolute top-4 left-4 right-4 z-20 bg-rose-950/90 border border-rose-800 text-rose-200 p-3.5 rounded-2xl text-xs flex items-start gap-2.5 backdrop-blur-md">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="font-bold">Avatar Notice: </span>
            <span>{errorMessage}</span>
          </div>
        </div>
      )}

      {/* Top Status Badges */}
      <div className="relative z-10 p-4 flex items-center justify-between pointer-events-none">
        <div className="flex items-center gap-2 bg-stone-950/70 backdrop-blur-md border border-stone-800/80 px-3 py-1.5 rounded-full text-xs pointer-events-auto">
          <span className={`w-2 h-2 rounded-full ${isLoaded ? (isSpeaking ? 'bg-amber-400 animate-ping' : 'bg-emerald-400') : 'bg-stone-500'}`} />
          <span className="font-semibold text-stone-200">
            {!isLoaded ? 'Loading...' : isSpeaking ? 'Speaking (Lip-Sync Active)' : status === 'thinking' ? 'Thinking Mode' : 'Listening Mode'}
          </span>
        </div>

        {/* Status Toggle Button (Listening vs Thinking) */}
        {isLoaded && (
          <button
            onClick={handleToggleStatus}
            className="flex items-center gap-1.5 bg-stone-950/70 hover:bg-stone-800/80 backdrop-blur-md border border-stone-800 text-stone-300 hover:text-white px-3 py-1.5 rounded-full text-xs font-medium pointer-events-auto transition"
            title="Toggle idle animation between listening and thinking"
          >
            {status === 'listening' ? (
              <>
                <Smile className="w-3.5 h-3.5 text-emerald-400" />
                <span>Mode: Listening</span>
              </>
            ) : (
              <>
                <Brain className="w-3.5 h-3.5 text-purple-400" />
                <span>Mode: Thinking</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Bottom Floating Control Bar (Demonstrates Lip-Sync Functionality) */}
      <div className="relative z-10 p-4 bg-gradient-to-t from-stone-950/95 via-stone-950/60 to-transparent flex items-center justify-between gap-3">
        <div>
          <div className="text-xs font-bold text-white flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>InterviewFlowAI 3D Engine</span>
          </div>
          <p className="text-[11px] text-stone-400">
            Real-time Oculus viseme lip sync
          </p>
        </div>

        {/* Action Button: Play Sample Audio & Lip-Sync */}
        <div className="flex items-center gap-2">
          {!isSpeaking ? (
            <button
              onClick={handlePlaySample}
              disabled={!isLoaded}
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-stone-950 font-bold text-xs flex items-center gap-2 shadow-lg transition"
            >
              <Volume2 className="w-4 h-4" />
              <span>Test Lip-Sync Audio</span>
            </button>
          ) : (
            <button
              onClick={handleStop}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg transition"
            >
              <Square className="w-3.5 h-3.5 fill-white" />
              <span>Stop Audio</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

