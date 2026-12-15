import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, ArrowRight, ShieldCheck, Cpu, Tv, Bot } from 'lucide-react';
import neonCityBackdrop from '../assets/images/colorful_neon_metropolis_1797242094716.jpg';
import bwdEmblem from '../assets/images/bwd_xmd_emblem_1797162346057.jpg';

interface IntroSplashProps {
  onComplete: () => void;
}

const AUDIO_PREF_KEY = 'bwd_xmd_audio_enabled';
const INTRO_DURATION_MS = 5000;

export const IntroSplash: React.FC<IntroSplashProps> = ({ onComplete }) => {
  const [progress, setProgress] = useState(0);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(AUDIO_PREF_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [spoken, setSpoken] = useState(false);
  const [exiting, setExiting] = useState(false);
  const finishedRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundStartedRef = useRef(false);
  const spokenRef = useRef(false);

  const stopAmbientSound = useCallback(() => {
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // ignore close errors
      }
      audioCtxRef.current = null;
    }
    soundStartedRef.current = false;
  }, []);

  const startAmbientSound = useCallback(() => {
    if (typeof window === 'undefined' || soundStartedRef.current) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.8);
      master.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 5.1);
      master.connect(ctx.destination);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(640, ctx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(1700, ctx.currentTime + 2.3);
      filter.frequency.exponentialRampToValueAtTime(520, ctx.currentTime + 5.0);
      filter.connect(master);

      const freqs = [130.81, 196.0, 233.08, 293.66, 392.0];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        osc.detune.setValueAtTime((idx - 2) * 4, ctx.currentTime);

        const voiceGain = ctx.createGain();
        voiceGain.gain.setValueAtTime(idx === 0 ? 0.3 : 0.14, ctx.currentTime);
        osc.connect(voiceGain);
        voiceGain.connect(filter);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 5.2);
      });

      audioCtxRef.current = ctx;
      soundStartedRef.current = true;
    } catch {
      // Browser autoplay restriction handled seamlessly via surface interaction
    }
  }, []);

  const speakWelcome = useCallback((force = false) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (spokenRef.current && !force) return;

    try {
      const synth = window.speechSynthesis;
      if (force) {
        synth.cancel();
      } else if (synth.speaking || synth.pending) {
        return;
      }

      const utterance = new SpeechSynthesisUtterance(
        'Welcome to BWD-XMD, the official platform powered by George Bush.',
      );
      utterance.rate = 0.96;
      utterance.pitch = 0.98;
      utterance.volume = 1;

      const voices = synth.getVoices();
      const preferred =
        voices.find(
          (v) =>
            v.lang.startsWith('en') &&
            /natural|google|daniel|samantha|aria|guy|premium/i.test(v.name),
        ) || voices.find((v) => v.lang.startsWith('en'));
      if (preferred) utterance.voice = preferred;

      utterance.onstart = () => {
        spokenRef.current = true;
        setSpoken(true);
      };
      utterance.onerror = () => {
        // Keep spokenRef false so user tap unlocks if autoplay was blocked
      };

      synth.speak(utterance);
      if (voices.length > 0) {
        spokenRef.current = true;
        setSpoken(true);
      }
    } catch {
      // Autoplay or speech API blocked cleanly; site remains usable
    }
  }, []);

  useEffect(() => {
    if (!audioEnabled) return;

    startAmbientSound();
    speakWelcome();

    const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    const handleVoicesChanged = () => {
      if (!spokenRef.current && audioEnabled) {
        speakWelcome();
      }
    };
    synth?.addEventListener?.('voiceschanged', handleVoicesChanged);

    const handleGestureUnlock = () => {
      if (!audioEnabled) return;
      if (audioCtxRef.current?.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => {});
      }
      if (!soundStartedRef.current) startAmbientSound();
      if (!spokenRef.current) speakWelcome();
    };

    window.addEventListener('pointerdown', handleGestureUnlock, { passive: true });
    window.addEventListener('touchstart', handleGestureUnlock, { passive: true });
    window.addEventListener('keydown', handleGestureUnlock, { passive: true });

    return () => {
      synth?.removeEventListener?.('voiceschanged', handleVoicesChanged);
      window.removeEventListener('pointerdown', handleGestureUnlock);
      window.removeEventListener('touchstart', handleGestureUnlock);
      window.removeEventListener('keydown', handleGestureUnlock);
      stopAmbientSound();
    };
  }, [audioEnabled, speakWelcome, startAmbientSound, stopAmbientSound]);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const stopSoundRef = useRef(stopAmbientSound);
  stopSoundRef.current = stopAmbientSound;

  useEffect(() => {
    const started = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - started;
      const pct = Math.min(100, (elapsed / INTRO_DURATION_MS) * 100);
      setProgress(pct);

      if (elapsed >= INTRO_DURATION_MS && !finishedRef.current) {
        finishedRef.current = true;
        setExiting(true);
        stopSoundRef.current();
        window.setTimeout(() => onCompleteRef.current(), 350);
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const toggleAudio = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !audioEnabled;
    setAudioEnabled(next);
    try {
      localStorage.setItem(AUDIO_PREF_KEY, String(next));
    } catch {
      // ignore storage errors
    }
    if (next) {
      startAmbientSound();
      speakWelcome(true);
    } else {
      spokenRef.current = false;
      setSpoken(false);
      stopAmbientSound();
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    }
  };

  const handleSurfaceUnlock = () => {
    if (audioEnabled) {
      if (audioCtxRef.current?.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => {});
      }
      if (!soundStartedRef.current) startAmbientSound();
      if (!spoken) speakWelcome(true);
    }
  };

  const handleSkip = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (finishedRef.current) return;
    finishedRef.current = true;
    setExiting(true);
    stopAmbientSound();
    window.setTimeout(onComplete, 240);
  };

  return (
    <div
      onClick={handleSurfaceUnlock}
      className={`fixed inset-0 z-50 flex flex-col justify-between bg-[#040711] transition-opacity duration-500 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="dialog"
      aria-label="BWD-XMD Enterprise Platform Introduction"
    >
      {/* Colourful Neon High-Tech Metropolis Backdrop */}
      <div className="absolute inset-0 overflow-hidden">
        <img
          src={neonCityBackdrop}
          alt="Futuristic colourful neon city skyline"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover scale-105 saturate-125 transition-transform duration-[5000ms] ease-out"
          style={{ transform: `scale(${1.02 + progress * 0.0008})` }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#040711] via-[#040711]/70 to-[#040711]/55" />
        <div className="absolute inset-0 bg-cyber-grid opacity-25" />
        <div className="absolute inset-x-0 top-1/3 h-px bg-gradient-to-r from-transparent via-[#00F0FF]/60 to-[#8B5CF6]/50 animate-horizon-sweep" />
      </div>

      {/* Top Executive Bar */}
      <div className="relative z-10 flex items-center justify-between px-6 py-5 sm:px-10">
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs tracking-widest text-[#00F0FF] tabular-nums">
            WWW.BWDOFICIALSITE.COM · {Math.round(progress)}%
          </span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleAudio}
            className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-[#090F22]/90 border border-[#00F0FF]/35 text-xs font-medium text-[#00F0FF] hover:bg-[#00F0FF]/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {audioEnabled ? (
              <Volume2 className="w-4 h-4 text-[#00F0FF]" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400" />
            )}
            {audioEnabled ? 'Audio Briefing On' : 'Enable Briefing'}
          </button>
          <button
            type="button"
            onClick={handleSkip}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-lg bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            Enter Platform
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Center Executive Brand Reveal */}
      <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center max-w-4xl mx-auto">
        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border border-[#00F0FF]/60 mb-6 shadow-[0_0_50px_rgba(0,240,255,0.24)]">
          <img
            src={bwdEmblem}
            alt="BWD-XMD Cyber Emblem"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>

        <p className="font-mono text-[11px] sm:text-xs uppercase tracking-[0.28em] text-[#00F0FF] mb-2">
          Official Digital Ecosystem · Powered by George Bush
        </p>
        <h1 className="font-display text-4xl sm:text-6xl font-bold tracking-tight text-white text-balance">
          BWD-XMD Platform
        </h1>
        <p className="mt-4 text-sm sm:text-base text-slate-200 max-w-2xl leading-relaxed">
          Unified infrastructure for autonomous WhatsApp V2.0 bot operations, BUSH BRAIN multi-agent intelligence, global Free-to-Air live broadcast media, and instant Google or Email access control.
        </p>

        {/* 3 Core Architectural Pillars */}
        <div className="mt-7 grid sm:grid-cols-3 gap-3 w-full text-left">
          <div className="rounded-xl bg-[#090F22]/85 border border-white/10 px-4 py-3.5 backdrop-blur-md">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#00F0FF]">
              <Cpu className="w-4 h-4 shrink-0" />
              <span>BUSH BRAIN AI</span>
            </div>
            <p className="mt-1 text-xs text-slate-300">
              12 specialized AI agents with instant document, code, and media workflows.
            </p>
          </div>
          <div className="rounded-xl bg-[#090F22]/85 border border-white/10 px-4 py-3.5 backdrop-blur-md">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#8B5CF6]">
              <Bot className="w-4 h-4 shrink-0" />
              <span>WhatsApp V2.0 Engine</span>
            </div>
            <p className="mt-1 text-xs text-slate-300">
              550+ modular automation commands, QR &amp; pairing handshake, and live bridge.
            </p>
          </div>
          <div className="rounded-xl bg-[#090F22]/85 border border-white/10 px-4 py-3.5 backdrop-blur-md">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#EC4899]">
              <Tv className="w-4 h-4 shrink-0" />
              <span>Universal Live Media</span>
            </div>
            <p className="mt-1 text-xs text-slate-300">
              Kenyan &amp; global FTA TV, 8 decoder lineups, YouTube live streams, and radio.
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Progress & Security Line */}
      <div className="relative z-10 px-6 pb-8 sm:px-10 max-w-2xl w-full mx-auto space-y-2.5">
        <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#00F0FF] via-[#8B5CF6] to-[#EC4899] transition-[width] duration-75"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00F0FF]" />
            <span>Owner: GEORGE BUSH · bushgeorge477@gmail.com · +254 768 832 979</span>
          </span>
          <span className="font-mono text-[#00F0FF] tabular-nums">
            {((5000 - (progress / 100) * 5000) / 1000).toFixed(1)}s
          </span>
        </div>
      </div>
    </div>
  );
};
