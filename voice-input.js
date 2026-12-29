/* PS-04 Check Post Entry Terminal
 * voice-input.js
 *
 * Dictation for the officer's observation, using the browser's own speech
 * recognition (SpeechRecognition / webkitSpeechRecognition).
 *
 * No API key, no paid service. Chrome and Edge ship it. Firefox and Safari
 * do not, and the caller is told so plainly rather than left with a button
 * that does nothing.
 *
 * The transcript is kept in the language that was spoken. Nothing here
 * translates it.
 */
(function (global) {
  'use strict';

  var LANGS = {
    'kn-IN': { label: 'Kannada', native: 'ಕನ್ನಡ' },
    'hi-IN': { label: 'Hindi', native: 'हिन्दी' },
    'en-IN': { label: 'English', native: 'English' }
  };

  var ERROR_TEXT = {
    'not-allowed': 'Microphone access was blocked. Allow the microphone for this site in the browser, or type the observation instead.',
    'service-not-allowed': 'The browser refused its speech service. Type the observation instead.',
    'audio-capture': 'No microphone was found. Type the observation instead.',
    'no-speech': 'Nothing was heard. Move closer to the microphone and try again.',
    'network': 'The browser could not reach its speech service. Check the connection, or type the observation instead.',
    'aborted': 'Dictation stopped.',
    'language-not-supported': 'This browser does not recognise the selected language. Try another language, or type the observation instead.'
  };

  function SpeechRecognitionCtor() {
    return global.SpeechRecognition || global.webkitSpeechRecognition || null;
  }

  function isSupported() {
    return !!SpeechRecognitionCtor();
  }

  function Dictation(handlers) {
    this.h = handlers || {};
    this.recognition = null;
    this.status = 'idle';         // idle | recording | stopping
    this.lang = 'kn-IN';
    this.finalText = '';
    this.interimText = '';
    this.startedAt = 0;
    this.timer = null;
    this.restarts = 0;
    this.fatal = false;
  }

  Dictation.prototype.supported = isSupported;

  Dictation.prototype.setLang = function (lang) {
    if (this.status === 'recording') return false;
    this.lang = lang;
    return true;
  };

  Dictation.prototype.emit = function (name, payload) {
    var fn = this.h[name];
    if (typeof fn === 'function') fn(payload);
  };

  Dictation.prototype.tick = function () {
    var self = this;
    this.timer = global.setInterval(function () {
      self.emit('tick', { seconds: Math.round((Date.now() - self.startedAt) / 1000) });
    }, 250);
  };

  Dictation.prototype.start = function () {
    var Ctor = SpeechRecognitionCtor();
    if (!Ctor) {
      this.emit('error', { code: 'unsupported', message: 'This browser has no speech recognition.' });
      return false;
    }
    if (this.status === 'recording') return false;

    var self = this;
    this.finalText = '';
    this.interimText = '';
    this.restarts = 0;
    this.fatal = false;
    this.status = 'recording';
    this.startedAt = Date.now();
    this.emit('start', { lang: this.lang });
    this.tick();

    var rec = new Ctor();
    this.recognition = rec;
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = function (event) {
      var interim = '';
      for (var i = event.resultIndex; i < event.results.length; i += 1) {
        var res = event.results[i];
        var text = res[0] && res[0].transcript ? res[0].transcript : '';
        if (res.isFinal) self.finalText += (self.finalText ? ' ' : '') + text.trim();
        else interim += text;
      }
      self.interimText = interim.trim();
      self.emit('partial', { final: self.finalText, interim: self.interimText });
    };

    rec.onerror = function (event) {
      var code = event.error || 'unknown';
      if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture' || code === 'language-not-supported') {
        self.fatal = true;
      }
      if (code === 'aborted') return;
      self.emit('error', { code: code, message: ERROR_TEXT[code] || ('Speech recognition stopped: ' + code) });
    };

    rec.onend = function () {
      // Chrome ends a continuous session after a pause. Keep listening while
      // the officer still has the microphone open, but never loop on a
      // permission failure.
      if (self.status === 'recording' && !self.fatal && self.restarts < 6) {
        self.restarts += 1;
        try {
          rec.start();
          return;
        } catch (e) {
          /* fall through to finish */
        }
      }
      self.finish();
    };

    try {
      rec.start();
    } catch (e) {
      this.status = 'idle';
      this.clearTimer();
      this.emit('error', { code: 'start-failed', message: 'The microphone could not be opened: ' + (e && e.message ? e.message : e) });
      return false;
    }
    return true;
  };

  Dictation.prototype.stop = function () {
    if (this.status !== 'recording') return;
    this.status = 'stopping';
    try { this.recognition.stop(); } catch (e) { this.finish(); }
  };

  Dictation.prototype.finish = function () {
    this.clearTimer();
    var text = (this.finalText + ' ' + this.interimText).replace(/\s+/g, ' ').trim();
    this.status = 'idle';
    this.recognition = null;
    this.emit('end', {
      text: text,
      lang: this.lang,
      langLabel: LANGS[this.lang] ? LANGS[this.lang].label : this.lang,
      seconds: this.startedAt ? Math.round((Date.now() - this.startedAt) / 1000) : 0
    });
  };

  Dictation.prototype.clearTimer = function () {
    if (this.timer) {
      global.clearInterval(this.timer);
      this.timer = null;
    }
  };

  global.CP = global.CP || {};
  global.CP.voice = {
    isSupported: isSupported,
    LANGS: LANGS,
    create: function (handlers) { return new Dictation(handlers); }
  };
})(window);
