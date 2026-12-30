
import { useRef, useState } from 'react';

function VoiceControl({ onSelect, onVoiceCommand }) {
  const recognitionRef = useRef(null);

  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState('Ready to explore');

  function startListening() {
    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setMessage('Speech recognition is not supported here');
      return;
    }

    const recognition = new SpeechRecognition();

    recognition.lang = 'en-IN';
    recognition.continuous = false;
    recognition.interimResults = false;

    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setListening(true);
      setMessage('Listening...');
    };

    recognition.onresult = (event) => {
      const transcript =
        event.results[0][0].transcript.toLowerCase().trim();

      setMessage(`Heard: "${transcript}"`);

      const returnCommands = [
        'universe',
        'go back',
        'go back to the universe',
        'return',
        'return to the universe',
        'back to space',
        'go home',
        'home',
        'exit planet',
        'leave planet'
      ];

      if (
        returnCommands.some(command =>
          transcript.includes(command)
        )
      ) {
        onSelect?.(null);
        setMessage('Returning to the universe...');
      }

      else if (
        transcript.includes('alien') ||
        transcript.includes('first planet')
      ) {
        onVoiceCommand?.();
        onSelect?.('alien-planet');
        setMessage('Exploring Alien Planet');
      }

      else if (
        transcript.includes('distant') ||
        transcript.includes('second planet')
      ) {
        onVoiceCommand?.();
        onSelect?.('distant-planet');
        setMessage('Exploring Distant Planet');
      }

      else {
        setMessage(`Command not recognised: "${transcript}"`);
      }
    };

    recognition.onerror = (event) => {
      setMessage(`Could not hear that: ${event.error}`);
      setListening(false);
    };

    recognition.onend = () => {
      setListening(false);
    };

    try {
      recognition.start();
    } catch {
      setListening(false);
      setMessage('Please try again.');
    }
  }

  return (
    <div className="voice-control">

      <button
        className={`voice-button ${listening ? 'listening' : ''}`}
        onClick={startListening}
        disabled={listening}
        aria-label="Start voice command"
      >
        {listening ? '🎙️' : '🎤'}
      </button>

      <p className="voice-message">
        {message}
      </p>

    </div>
  );
}

export default VoiceControl;
