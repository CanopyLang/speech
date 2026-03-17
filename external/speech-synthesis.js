// Canopy Speech Synthesis FFI — Web Speech Synthesis API wrapper
//
// Imported in Speech.can and Speech/Synthesis.can via:
//   foreign import javascript "external/speech-synthesis.js" as SynthFFI

var _Speech_nextUtteranceId = 0;
var _Speech_utteranceMap = {};
var _Speech_eventCallback = null;
var _Speech_voicesCallback = null;

/**
 * Check whether the Speech Synthesis API is available in this browser.
 * @canopy-type a
 * @name isSynthesisAvailable
 * @returns {Object} A Scheduler Task resolving to Bool
 */
function isSynthesisAvailable() {
    return _Scheduler_succeed(
        typeof window !== 'undefined' &&
        typeof window.speechSynthesis !== 'undefined'
    );
}

/**
 * Get the list of voices available on this device.
 * Voices may load asynchronously after page load.
 * @canopy-type a
 * @name getVoices
 * @returns {Object} A Scheduler Task resolving to List Voice
 */
function getVoices() {
    return _Scheduler_binding(function(callback) {
        if (typeof window === 'undefined' || !window.speechSynthesis) {
            callback(_Scheduler_succeed(_List_Nil));
            return;
        }
        var voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
            callback(_Scheduler_succeed(_Speech_voiceListToCanopy(voices)));
            return;
        }
        var onChanged = function() {
            var v = window.speechSynthesis.getVoices();
            window.speechSynthesis.removeEventListener('voiceschanged', onChanged);
            callback(_Scheduler_succeed(_Speech_voiceListToCanopy(v)));
        };
        window.speechSynthesis.addEventListener('voiceschanged', onChanged);
    });
}

function _Speech_voiceListToCanopy(voices) {
    var list = _List_Nil;
    for (var i = voices.length - 1; i >= 0; i--) {
        var v = voices[i];
        list = _List_Cons({
            name: v.name,
            lang: v.lang,
            isDefault: v.default,
            localService: v.localService,
            voiceUri: v.voiceURI
        }, list);
    }
    return list;
}

/**
 * Speak an utterance. Creates a SpeechSynthesisUtterance, configures it,
 * and adds it to the speech queue.
 * @canopy-type a -> b
 * @name speak
 * @param {Object} utterance - Canopy Utterance record
 * @returns {Object} A Scheduler Task resolving to UtteranceId or Error
 */
function speak(utterance) {
    return _Scheduler_binding(function(callback) {
        if (typeof window === 'undefined' || !window.speechSynthesis) {
            callback(_Scheduler_fail({ $: 'ApiUnavailable' }));
            return;
        }
        var utt = new SpeechSynthesisUtterance(utterance.text);
        var id = _Speech_nextUtteranceId++;
        var canopyId = { $: 'UtteranceId', a: id };

        if (utterance.voice.$ !== 'Nothing') {
            var voiceUri = utterance.voice.a.voiceUri;
            var voices = window.speechSynthesis.getVoices();
            for (var i = 0; i < voices.length; i++) {
                if (voices[i].voiceURI === voiceUri) {
                    utt.voice = voices[i];
                    break;
                }
            }
        }

        if (utterance.lang.$ !== 'Nothing') {
            utt.lang = utterance.lang.a;
        }

        utt.rate = utterance.rate;
        utt.pitch = utterance.pitch;
        utt.volume = utterance.volume;

        _Speech_utteranceMap[id] = utt;

        var startTime = 0;

        utt.onstart = function() {
            startTime = Date.now();
            _Speech_dispatchEvent({ $: 'Started', a: canopyId });
        };

        utt.onend = function() {
            delete _Speech_utteranceMap[id];
            _Speech_dispatchEvent({ $: 'Ended', a: canopyId });
        };

        utt.onpause = function() {
            _Speech_dispatchEvent({ $: 'Paused', a: canopyId });
        };

        utt.onresume = function() {
            _Speech_dispatchEvent({ $: 'Resumed', a: canopyId });
        };

        utt.onboundary = function(e) {
            var elapsed = startTime > 0 ? (Date.now() - startTime) / 1000.0 : 0.0;
            var bType = e.name === 'sentence' ? { $: 'Sentence' } : { $: 'Word' };
            _Speech_dispatchEvent({
                $: 'Boundary',
                a: canopyId,
                b: {
                    charIndex: e.charIndex || 0,
                    charLength: e.charLength || 0,
                    boundaryType: bType,
                    elapsedTime: elapsed
                }
            });
        };

        utt.onerror = function(e) {
            delete _Speech_utteranceMap[id];
            var synthErr;
            switch (e.error) {
                case 'canceled':
                    synthErr = { $: 'Canceled' }; break;
                case 'interrupted':
                    synthErr = { $: 'Interrupted' }; break;
                case 'audio-busy':
                    synthErr = { $: 'AudioBusy' }; break;
                case 'audio-hardware':
                    synthErr = { $: 'AudioHardware' }; break;
                case 'network':
                    synthErr = { $: 'SynthNetwork' }; break;
                case 'language-unavailable':
                    synthErr = { $: 'SynthLanguageUnavailable' }; break;
                default:
                    synthErr = { $: 'SynthUnknown', a: e.error || 'unknown' }; break;
            }
            _Speech_dispatchEvent({ $: 'SynthError', a: canopyId, b: synthErr });
        };

        window.speechSynthesis.speak(utt);
        callback(_Scheduler_succeed(canopyId));
    });
}

function _Speech_dispatchEvent(event) {
    if (_Speech_eventCallback) {
        _Speech_eventCallback(event);
    }
}

/**
 * Cancel all speech. Clears the queue and stops current utterance.
 * @canopy-type a
 * @name cancel
 */
var cancel = _Platform_leaf('Speech.Synthesis');
var _Speech_Synthesis_cancel = function() {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
    }
};
cancel = (function() {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
    }
    return false;
})();

/**
 * Pause the currently speaking utterance.
 * @canopy-type a
 * @name pause
 */
var pause = (function() {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.pause();
    }
    return false;
})();

/**
 * Resume a paused utterance.
 * @canopy-type a
 * @name resume
 */
var resume = (function() {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.resume();
    }
    return false;
})();

/**
 * Check whether the synthesizer is currently speaking.
 * @canopy-type a
 * @name isSpeaking
 * @returns {Object} A Scheduler Task resolving to Bool
 */
function isSpeaking() {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
        return _Scheduler_succeed(window.speechSynthesis.speaking);
    }
    return _Scheduler_succeed(false);
}

/**
 * Check whether the synthesizer is currently paused.
 * @canopy-type a
 * @name isPaused
 * @returns {Object} A Scheduler Task resolving to Bool
 */
function isPaused() {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
        return _Scheduler_succeed(window.speechSynthesis.paused);
    }
    return _Scheduler_succeed(false);
}

/**
 * Check whether there are utterances in the queue.
 * @canopy-type a
 * @name isPending
 * @returns {Object} A Scheduler Task resolving to Bool
 */
function isPending() {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
        return _Scheduler_succeed(window.speechSynthesis.pending);
    }
    return _Scheduler_succeed(false);
}

/**
 * Subscribe to speech synthesis events by registering a callback.
 * @canopy-type (a -> b) -> c
 * @name onSynthEvent
 * @param {function} callback - Function called with each Event
 * @returns {Object} A Scheduler Task that never completes (long-lived subscription)
 */
function onSynthEvent(callback) {
    return _Scheduler_binding(function(_callbackUnused) {
        _Speech_eventCallback = function(event) {
            _Scheduler_rawSpawn(callback(event));
        };
        return function() {
            _Speech_eventCallback = null;
        };
    });
}

/**
 * Subscribe to voice list changes.
 * @canopy-type (a -> b) -> c
 * @name onVoicesChanged
 * @param {function} callback - Function called with the new voice list
 * @returns {Object} A Scheduler Task that never completes (long-lived subscription)
 */
function onVoicesChanged(callback) {
    return _Scheduler_binding(function(_callbackUnused) {
        if (typeof window === 'undefined' || !window.speechSynthesis) {
            return function() {};
        }
        var handler = function() {
            var voices = _Speech_voiceListToCanopy(window.speechSynthesis.getVoices());
            _Scheduler_rawSpawn(callback(voices));
        };
        window.speechSynthesis.addEventListener('voiceschanged', handler);
        return function() {
            window.speechSynthesis.removeEventListener('voiceschanged', handler);
        };
    });
}
