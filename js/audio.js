/**
 * js/audio.js — Phát âm Web Speech API (Từ vựng, IPA, Bài mẫu) & Trình phát Nghe 2 chế độ (Học / Thi)
 */
window.AppAudio = (function () {
  let voices = [];
  let selectedVoiceIndex = -1;
  let speechRate = 1.0;

  function loadVoices() {
    if (!('speechSynthesis' in window)) return [];
    const all = window.speechSynthesis.getVoices() || [];
    voices = all.filter(v => v.lang && v.lang.toLowerCase().startsWith('en'));
    if (voices.length === 0) voices = all;
    return voices;
  }

  function setVoiceIndex(idx) {
    selectedVoiceIndex = parseInt(idx, 10);
  }

  function setSpeechRate(rate) {
    speechRate = parseFloat(rate) || 1.0;
  }

  function speak(text, customRate) {
    if (!('speechSynthesis' in window)) {
      alert('Trình duyệt của bạn chưa hỗ trợ đọc âm thanh tự động (Web Speech API).');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const list = voices.length ? voices : loadVoices();
    if (!isNaN(selectedVoiceIndex) && selectedVoiceIndex >= 0 && list[selectedVoiceIndex]) {
      utter.voice = list[selectedVoiceIndex];
      utter.lang = list[selectedVoiceIndex].lang;
    } else {
      const gb = list.find(v => v.lang === 'en-GB') || list[0];
      if (gb) {
        utter.voice = gb;
        utter.lang = gb.lang;
      } else {
        utter.lang = 'en-GB';
      }
    }
    utter.rate = customRate || speechRate || 1.0;
    window.speechSynthesis.speak(utter);
  }

  function stopSpeech() {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  function formatTime(sec) {
    if (!isFinite(sec) || sec < 0) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  return {
    loadVoices,
    setVoiceIndex,
    setSpeechRate,
    speak,
    stopSpeech,
    formatTime
  };
})();
