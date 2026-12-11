// Audio player module: Local MP3 file playback and shadowing loop with requestAnimationFrame.
import { WakeLock } from './wake-lock.js';
import { MediaSession } from './media-session.js';
import { AudioPack } from './audio-pack.js';

export const AudioPlayer = {
  isPlaying: false,
  isPaused: false,
  currentPhase: 'idle', // 'idle' | 'listening' | 'speaking'
  currentSentence: null,
  lang: 'es',
  speed: 1.0,
  waitMultiplier: 1.2,
  repeatCount: 2,
  currentIteration: 0,
  speechDuration: 0,
  audio: null,
  activeObjectUrl: null,
  rafId: null,
  timerId: null,
  ttsActive: false,
  ttsNoticeShown: false,
  listeningStartWallTime: 0,
  listeningEstimatedDuration: 0,
  speakingStartTime: 0,
  speakingTotalDuration: 0,
  speakingElapsedBeforePause: 0,
  callbacks: {
    onPhaseChange: () => {},
    onProgress: () => {},
    onSentenceComplete: () => {},
    onPrevious: () => {},
    onNext: () => {},
    onTtsUnavailable: () => {}
  },

  setLanguage(lang) {
    this.lang = ['ko', 'en', 'es', 'ja'].includes(lang) ? lang : 'es';
  },

  getAudioUrl(sentence, lang = 'es', voice = 'female') {
    return AudioPack.resolveUrl(sentence, lang, voice);
  },

  setCallbacks(cb) {
    this.callbacks = { ...this.callbacks, ...cb };
  },

  setSpeed(speed) {
    this.speed = speed;
    if (this.audio) {
      this.audio.playbackRate = this.speed;
    }
  },

  setWaitMultiplier(mult) {
    this.waitMultiplier = mult;
  },

  setRepeatCount(count) {
    this.repeatCount = count;
  },

  start(sentence) {
    this.stopAudio();
    this.currentSentence = sentence;
    this.currentIteration = 1;
    this.speakingElapsedBeforePause = 0;
    this.isPlaying = true;
    this.isPaused = false;
    WakeLock.request();
    MediaSession.updateMetadata(sentence, this.lang);
    MediaSession.setPlaybackState('playing');
    this.playListeningPhase();
  },

  async playListeningPhase() {
    if (!this.isPlaying || this.isPaused || !this.currentSentence) return;

    this.currentPhase = 'listening';
    this.cancelAnimation();

    this.callbacks.onPhaseChange('listening', {
      iteration: this.currentIteration,
      totalIterations: this.repeatCount
    });

    const sentence = this.currentSentence;
    const rawSrc = this.getAudioUrl(sentence, this.lang);
    const cachedRes = rawSrc ? await AudioPack.matchCached(rawSrc, this.lang) : null;
    if (!this.isPlaying || this.isPaused || this.currentSentence !== sentence || this.currentPhase !== 'listening') {
      return;
    }

    const text = this.currentSentence[this.lang] || this.currentSentence.target || this.currentSentence.es || '';
    this.listeningEstimatedDuration = Math.max(1.2, (text.length * 0.08) / this.speed);

    if (!cachedRes && !rawSrc) {
      this.fallbackToSpeechSynthesis(text);
      return;
    }

    this.revokeObjectUrl();
    let src = rawSrc;
    if (cachedRes) {
      this.activeObjectUrl = URL.createObjectURL(await cachedRes.blob());
      src = this.activeObjectUrl;
    }

    if (!this.audio) {
      this.audio = new Audio();
    } else {
      this.audio.pause();
    }

    this.audio.src = src;
    this.audio.playbackRate = this.speed;

    let fellBack = false;
    const handleFallback = () => {
      if (fellBack || !this.isPlaying || this.currentPhase !== 'listening') return;
      fellBack = true;
      this.fallbackToSpeechSynthesis(text);
    };

    this.audio.onloadedmetadata = () => {
      if (this.audio && this.audio.duration && !isNaN(this.audio.duration)) {
        this.speechDuration = this.audio.duration;
      }
    };

    this.audio.onended = () => {
      this.cancelAnimation();
      this.speechDuration = (this.audio && this.audio.duration && !isNaN(this.audio.duration))
        ? this.audio.duration
        : this.listeningEstimatedDuration;
      this.callbacks.onProgress('listening', 1.0, 0);
      this.playSpeakingPhase();
    };

    this.audio.onerror = handleFallback;
    const playPromise = this.audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(handleFallback);
    }
    this.startListeningAnimation();
  },

  runSilentListeningFallback() {
    this.cancelAnimation();
    const fallbackDuration = this.listeningEstimatedDuration;
    this.speechDuration = fallbackDuration;
    const startMs = performance.now();

    const step = (now) => {
      if (!this.isPlaying || this.isPaused || this.currentPhase !== 'listening') return;
      const elapsed = (now - startMs) / 1000;
      this.callbacks.onProgress('listening', Math.min(1.0, elapsed / fallbackDuration), 0);
      if (elapsed < fallbackDuration) {
        this.rafId = requestAnimationFrame(step);
      } else {
        this.callbacks.onProgress('listening', 1.0, 0);
        this.playSpeakingPhase();
      }
    };

    this.rafId = requestAnimationFrame(step);
  },

  fallbackToSpeechSynthesis(text) {
    this.cancelAnimation();
    const notifyOnce = () => {
      if (!this.ttsNoticeShown) {
        this.ttsNoticeShown = true;
        this.callbacks.onTtsUnavailable?.();
      }
    };

    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      notifyOnce();
      this.runSilentListeningFallback();
      return;
    }

    window.speechSynthesis.cancel();
    this.ttsActive = true;
    const ttsLangMap = { ko: 'ko-KR', en: 'en-US', es: 'es-ES', ja: 'ja-JP' };
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = ttsLangMap[this.lang] || 'es-ES';
    utter.rate = this.speed;

    const startMs = performance.now();
    const est = this.listeningEstimatedDuration;
    const animateTts = (now) => {
      if (!this.ttsActive || !this.isPlaying || this.isPaused || this.currentPhase !== 'listening') return;
      const elapsed = (now - startMs) / 1000;
      this.callbacks.onProgress('listening', Math.min(0.95, elapsed / est), 0);
      this.rafId = requestAnimationFrame(animateTts);
    };

    utter.onend = () => {
      if (!this.ttsActive || !this.isPlaying || this.currentPhase !== 'listening') return;
      this.ttsActive = false;
      this.cancelAnimation();
      this.speechDuration = Math.max(0.8, (performance.now() - startMs) / 1000);
      this.callbacks.onProgress('listening', 1.0, 0);
      this.playSpeakingPhase();
    };

    utter.onerror = () => {
      if (!this.ttsActive) return;
      this.ttsActive = false;
      notifyOnce();
      this.runSilentListeningFallback();
    };

    this.rafId = requestAnimationFrame(animateTts);
    window.speechSynthesis.speak(utter);
  },

  startListeningAnimation() {
    this.cancelAnimation();

    const loop = () => {
      if (!this.isPlaying || this.isPaused || this.currentPhase !== 'listening') return;

      let progress = 0;
      if (this.audio && this.audio.duration && !isNaN(this.audio.duration) && this.audio.duration > 0) {
        progress = Math.min(1.0, this.audio.currentTime / this.audio.duration);
      }
      this.callbacks.onProgress('listening', progress, 0);
      this.rafId = requestAnimationFrame(loop);
    };

    this.rafId = requestAnimationFrame(loop);
  },

  playSpeakingPhase() {
    if (!this.isPlaying || this.isPaused) return;

    this.currentPhase = 'speaking';
    this.cancelAnimation();

    const duration = this.speechDuration || this.listeningEstimatedDuration || 1.5;
    this.speakingTotalDuration = duration * this.waitMultiplier;
    this.speakingElapsedBeforePause = 0;
    this.speakingStartTime = performance.now();

    this.callbacks.onPhaseChange('speaking', {
      iteration: this.currentIteration,
      totalIterations: this.repeatCount,
      waitDuration: this.speakingTotalDuration
    });

    this.startSpeakingAnimation();
  },

  startSpeakingAnimation() {
    this.cancelAnimation();
    this.speakingStartTime = performance.now();

    const loop = (now) => {
      if (!this.isPlaying || this.isPaused || this.currentPhase !== 'speaking') return;

      const elapsedSinceResume = (now - this.speakingStartTime) / 1000;
      const totalElapsed = this.speakingElapsedBeforePause + elapsedSinceResume;
      const progress = Math.min(1.0, Math.max(0, totalElapsed / this.speakingTotalDuration));
      const remaining = Math.max(0, this.speakingTotalDuration - totalElapsed);

      this.callbacks.onProgress('speaking', progress, remaining);

      if (totalElapsed < this.speakingTotalDuration) {
        this.rafId = requestAnimationFrame(loop);
      } else {
        this.callbacks.onProgress('speaking', 1.0, 0);

        if (this.repeatCount === 0 || this.currentIteration < this.repeatCount) {
          this.currentIteration += 1;
          this.playListeningPhase();
        } else {
          this.callbacks.onSentenceComplete(this.currentSentence);
        }
      }
    };

    this.rafId = requestAnimationFrame(loop);
  },

  togglePause() {
    if (!this.isPlaying) return;

    if (this.isPaused) {
      this.isPaused = false;
      WakeLock.request();
      MediaSession.setPlaybackState('playing');
      if (this.currentPhase === 'listening') {
        if (this.audio && this.audio.src) {
          this.audio.play();
          this.startListeningAnimation();
        } else {
          this.playListeningPhase();
        }
      } else if (this.currentPhase === 'speaking') {
        this.startSpeakingAnimation();
      }
    } else {
      this.isPaused = true;
      WakeLock.release();
      MediaSession.setPlaybackState('paused');
      if (this.currentPhase === 'listening' && this.audio) {
        this.audio.pause();
      } else if (this.currentPhase === 'speaking') {
        const elapsedSinceResume = (performance.now() - this.speakingStartTime) / 1000;
        this.speakingElapsedBeforePause += elapsedSinceResume;
      }
      this.cancelAnimation();
    }
  },

  cancelAnimation() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  },

  revokeObjectUrl() {
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
  },

  stopAudio() {
    this.cancelAnimation();
    this.revokeObjectUrl();
    this.ttsActive = false;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
      this.audio.onloadedmetadata = null;
      this.audio.onended = null;
      this.audio.onerror = null;
    }
  },

  stop() {
    this.isPlaying = false;
    this.isPaused = false;
    this.currentPhase = 'idle';
    this.speakingElapsedBeforePause = 0;
    this.stopAudio();
    WakeLock.release();
    MediaSession.setPlaybackState('none');
    this.callbacks.onPhaseChange('idle', { iteration: 0, totalIterations: this.repeatCount });
  }
};

WakeLock.bindVisibility(() => AudioPlayer.isPlaying && !AudioPlayer.isPaused);

MediaSession.initHandlers({
  onPlay: () => {
    if (AudioPlayer.isPlaying && AudioPlayer.isPaused) {
      AudioPlayer.togglePause();
    } else if (AudioPlayer.currentSentence) {
      AudioPlayer.start(AudioPlayer.currentSentence);
    }
  },
  onPause: () => {
    if (AudioPlayer.isPlaying && !AudioPlayer.isPaused) {
      AudioPlayer.togglePause();
    }
  },
  onPrevious: () => AudioPlayer.callbacks.onPrevious?.(),
  onNext: () => AudioPlayer.callbacks.onNext?.()
});

