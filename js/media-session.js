// Media Session controller: integrates with OS lock screen and media notifications
export const MediaSession = {
  updateMetadata(sentence, lang = 'es', uiLang = 'ko') {
    if (!('mediaSession' in navigator) || !sentence) return;
    const albumText = sentence.level && sentence.category
      ? `${sentence.level} · ${sentence.category}`
      : (sentence.category || 'mimi Loop');

    navigator.mediaSession.metadata = new MediaMetadata({
      title: sentence[lang] || sentence.target || sentence.es || '',
      artist: sentence.translations?.[uiLang] || sentence[uiLang] || sentence.ko || '',
      album: albumText,
      artwork: [
        { src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png' }
      ]
    });
  },

  setPlaybackState(state) {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.playbackState = state;
  },

  initHandlers({ onPlay, onPause, onPrevious, onNext }) {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.setActionHandler('play', onPlay);
    navigator.mediaSession.setActionHandler('pause', onPause);
    navigator.mediaSession.setActionHandler('previoustrack', onPrevious);
    navigator.mediaSession.setActionHandler('nexttrack', onNext);
  }
};
