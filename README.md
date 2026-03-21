# canopy/speech

Text-to-speech synthesis and speech-to-text recognition using the Web Speech API.

## Installation

```
canopy install canopy/speech
```

## Core Concept

The Web Speech API covers two independent capabilities: synthesis (converting text into spoken audio) and recognition (converting microphone input into text). This package exposes them through two separate modules — `Speech.Synthesis` and `Speech.Recognition` — so you can depend on only what you need.

Synthesis works by queuing utterances. The browser speaks them in order using a voice selected from those installed on the user's system. Voice availability varies by platform, and the voice list loads asynchronously after page load; subscribe to `onVoicesChanged` before querying voices.

Recognition listens to the microphone and emits partial and final transcripts as they become available. It requires explicit microphone permission from the user and a network connection on most browsers (recognition is performed server-side).

Both capabilities are optional browser features. Check `isSynthesisAvailable` and `isRecognitionAvailable` before relying on either.

## Quick Start

### Text-to-Speech

```canopy
import Speech.Synthesis exposing (SpeechEvent(..))


type Msg
    = Speak
    | SpeechDone SpeechEvent


subscriptions _ =
    Speech.Synthesis.onEnd SpeechDone


update msg model =
    case msg of
        Speak ->
            ( { model | speaking = True }
            , Speech.Synthesis.speak "Hello, world."
            )

        SpeechDone _ ->
            ( { model | speaking = False }, Cmd.none )
```

### Speech-to-Text

```canopy
import Speech.Recognition exposing (RecognitionResult)


type Msg
    = StartListening
    | GotTranscript RecognitionResult
    | RecognitionFailed Speech.Recognition.Error


subscriptions _ =
    Sub.batch
        [ Speech.Recognition.onResult GotTranscript
        , Speech.Recognition.onError RecognitionFailed
        ]


update msg model =
    case msg of
        StartListening ->
            ( model
            , Speech.Recognition.start
                { language = "en-US"
                , continuous = False
                , interimResults = True
                }
            )

        GotTranscript result ->
            ( { model | transcript = result.transcript }, Cmd.none )

        RecognitionFailed err ->
            ( { model | error = Just err }, Cmd.none )
```

## Modules

### Speech.Synthesis

Commands and subscriptions for text-to-speech output.

```canopy
-- Speak
Speech.Synthesis.speak "Hello."                -- Speak with the default voice.
Speech.Synthesis.speakWith options "Hello."    -- Speak with explicit SpeechOptions.

-- Control playback
Speech.Synthesis.cancel   -- Stop speaking and clear the utterance queue.
Speech.Synthesis.pause    -- Pause the current utterance.
Speech.Synthesis.resume   -- Resume a paused utterance.

-- Voices
Speech.Synthesis.getVoices   -- Task Error (List Voice)

-- Subscriptions
Speech.Synthesis.onEnd (SpeechEvent -> msg)           -- Fires when an utterance finishes.
Speech.Synthesis.onVoicesChanged (List Voice -> msg)  -- Fires when the voice list is ready or updated.

-- Flags
Speech.Synthesis.isSynthesisAvailable   -- Bool
```

### Speech.Recognition

Commands and subscriptions for speech-to-text input.

```canopy
-- Control
Speech.Recognition.start config   -- Begin listening.
Speech.Recognition.stop            -- Stop listening and emit any final result.

-- Subscriptions
Speech.Recognition.onResult (RecognitionResult -> msg)
Speech.Recognition.onError  (Error -> msg)

-- Flags
Speech.Recognition.isRecognitionAvailable   -- Bool
```

## API Summary

### Speech.Synthesis Types

```canopy
type alias SpeechOptions =
    { voice : Maybe Voice
    , rate : Float       -- 0.1 to 10.0; default 1.0
    , pitch : Float      -- 0.0 to 2.0; default 1.0
    , volume : Float     -- 0.0 to 1.0; default 1.0
    , language : Language
    }

type SpeechEvent
    = Started
    | Ended
    | Paused
    | Resumed
    | Errored SpeechSynthesisError

type alias Voice =
    { name : String
    , language : Language
    , default : Bool
    , localService : Bool
    }
```

### Speech.Recognition Types

```canopy
type alias Config =
    { language : Language
    , continuous : Bool       -- Keep listening after each result.
    , interimResults : Bool   -- Emit partial transcripts as they form.
    }

type alias RecognitionResult =
    { transcript : String
    , confidence : Float
    , isFinal : Bool
    }
```

### Shared Types

```canopy
type Language = Language String   -- BCP-47 language tag, e.g. "en-US", "fr-FR".

type Error
    = ApiUnavailable   -- The API is not supported in this browser.
    | NetworkError     -- Recognition could not reach the server.
    | NotAllowed       -- Microphone permission was denied, or the page is not in focus.
    | UnknownError String
```

## Gotchas

**Voices load asynchronously.** Calling `getVoices` immediately at startup may return an empty list because the browser has not yet loaded the system voice catalogue. Subscribe to `onVoicesChanged` first and call `getVoices` inside that handler to ensure you receive the full list.

**Recognition requires microphone permission.** The first call to `Speech.Recognition.start` will prompt the user for microphone access. A `NotAllowed` error means the user denied permission, or permission was previously denied and must be reset in browser settings. Your application cannot request permission a second time without user intervention.

**Recognition is usually network-dependent.** Most browsers send audio to a remote service for transcription. A `NetworkError` during recognition typically means the user is offline or the recognition service is unreachable. Only a small number of browsers support fully on-device recognition.

**Browser support is uneven.** Speech synthesis is broadly available, but voice quality and language coverage vary widely by platform. Speech recognition has good support in Chrome/Edge but limited or absent support in Firefox and Safari. Always check `isSynthesisAvailable` and `isRecognitionAvailable` before building UI that depends on either.

**`cancel` clears the entire queue.** If multiple utterances have been queued with `speak`, calling `cancel` discards all of them, not just the currently playing one.

## License

BSD-3-Clause
