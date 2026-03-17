// Canopy Speech Recognition FFI — Web Speech Recognition API wrapper
//
// Imported in Speech.can and Speech/Recognition.can via:
//   foreign import javascript "external/speech-recognition.js" as RecogFFI

var _Recognition_instance = null;
var _Recognition_eventCallback = null;

/**
 * Check whether the Speech Recognition API is available.
 * @canopy-type a
 * @name isRecognitionAvailable
 * @returns {Object} A Scheduler Task resolving to Bool
 */
function isRecognitionAvailable() {
    return _Scheduler_succeed(
        typeof window !== 'undefined' &&
        (typeof window.SpeechRecognition !== 'undefined' ||
         typeof window.webkitSpeechRecognition !== 'undefined')
    );
}

/**
 * Request microphone permission for speech recognition.
 * @canopy-type a -> b
 * @name requestPermission
 * @param {Object} activation - UserActivated token
 * @returns {Object} A Scheduler Task resolving to Permission or Error
 */
function requestPermission(activation) {
    return _Scheduler_binding(function(callback) {
        if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            callback(_Scheduler_fail({ $: 'ApiUnavailable' }));
            return;
        }
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function(stream) {
            stream.getTracks().forEach(function(track) { track.stop(); });
            callback(_Scheduler_succeed({ $: 'Granted' }));
        }).catch(function(err) {
            if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
                callback(_Scheduler_fail({ $: 'NotAllowed' }));
            } else {
                callback(_Scheduler_fail({ $: 'UnknownError', a: err.message || 'Permission request failed' }));
            }
        });
    });
}

/**
 * Start speech recognition with the given config.
 * @canopy-type a -> b -> c
 * @name start
 * @param {Object} permitted - Permission token
 * @param {Object} config - Recognition config record
 * @returns {boolean} false (Cmd)
 */
function start(permitted, config) {
    return _startImpl(permitted, config);
}

function _startImpl(permitted, config) {
    if (typeof window === 'undefined') { return false; }

    var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { return false; }

    if (_Recognition_instance) {
        try { _Recognition_instance.abort(); } catch(e) {}
    }

    var recognition = new SpeechRecognition();
    recognition.lang = config.lang;
    recognition.continuous = config.continuous;
    recognition.interimResults = config.interimResults;
    recognition.maxAlternatives = config.maxAlternatives;

    _Recognition_instance = recognition;

    recognition.onresult = function(e) {
        var results = _List_Nil;
        for (var i = e.results.length - 1; i >= 0; i--) {
            var res = e.results[i];
            var alts = _List_Nil;
            for (var j = res.length - 1; j >= 0; j--) {
                alts = _List_Cons({
                    transcript: res[j].transcript,
                    confidence: res[j].confidence
                }, alts);
            }
            results = _List_Cons({
                alternatives: alts,
                isFinal: res.isFinal
            }, results);
        }
        _Recognition_dispatchEvent({ $: 'ResultReceived', a: results });
    };

    recognition.onspeechstart = function() {
        _Recognition_dispatchEvent({ $: 'SpeechStarted' });
    };

    recognition.onspeechend = function() {
        _Recognition_dispatchEvent({ $: 'SpeechEnded' });
    };

    recognition.onstart = function() {
        _Recognition_dispatchEvent({ $: 'RecognitionStarted' });
    };

    recognition.onend = function() {
        _Recognition_instance = null;
        _Recognition_dispatchEvent({ $: 'RecognitionEnded' });
    };

    recognition.onnomatch = function() {
        _Recognition_dispatchEvent({ $: 'NoMatch' });
    };

    recognition.onerror = function(e) {
        var code;
        switch (e.error) {
            case 'no-speech':
                code = { $: 'NoSpeech' }; break;
            case 'aborted':
                code = { $: 'Aborted' }; break;
            case 'audio-capture':
                code = { $: 'AudioCapture' }; break;
            case 'not-allowed':
                code = { $: 'NotAllowedError' }; break;
            case 'service-not-allowed':
                code = { $: 'ServiceNotAllowed' }; break;
            case 'bad-grammar':
                code = { $: 'BadGrammar' }; break;
            case 'language-not-supported':
                code = { $: 'LanguageNotSupported' }; break;
            default:
                code = { $: 'RecUnknown', a: e.error || 'unknown' }; break;
        }
        _Recognition_dispatchEvent({ $: 'RecognitionError', a: code });
    };

    try {
        recognition.start();
    } catch(e) {
        // Already started or other error
    }

    return false;
}

function _Recognition_dispatchEvent(event) {
    if (_Recognition_eventCallback) {
        _Recognition_eventCallback(event);
    }
}

/**
 * Stop speech recognition gracefully (returns final results).
 * @canopy-type a
 * @name stop
 */
var stop = (function() {
    if (_Recognition_instance) {
        try { _Recognition_instance.stop(); } catch(e) {}
    }
    return false;
})();

/**
 * Abort speech recognition immediately without returning results.
 * @canopy-type a
 * @name abort
 */
var abort = (function() {
    if (_Recognition_instance) {
        try { _Recognition_instance.abort(); } catch(e) {}
    }
    return false;
})();

/**
 * Subscribe to speech recognition events by registering a callback.
 * @canopy-type (a -> b) -> c
 * @name onRecognitionEvent
 * @param {function} callback - Function called with each Event
 * @returns {Object} A Scheduler Task that never completes (long-lived subscription)
 */
function onRecognitionEvent(callback) {
    return _Scheduler_binding(function(_callbackUnused) {
        _Recognition_eventCallback = function(event) {
            _Scheduler_rawSpawn(callback(event));
        };
        return function() {
            _Recognition_eventCallback = null;
        };
    });
}
