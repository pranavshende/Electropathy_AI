import { useState, useRef, useEffect, useCallback } from 'react';
import { SpeechRecognition as CapSpeechRecognition } from '@capacitor-community/speech-recognition';
import { Language } from '../i18n/translations';
import { isNative } from '../native/platform';
import { impactMedium } from '../native/haptics';

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechLang(lang: Language): string {
  if (lang === 'hi') return 'hi-IN';
  if (lang === 'mr') return 'mr-IN';
  return 'en-IN';
}

export function useVoiceInput(language: Language, onTranscript: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [nativeAvailable, setNativeAvailable] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onTranscriptRef = useRef(onTranscript);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    if (!isNative()) return;
    void CapSpeechRecognition.available()
      .then((res) => setNativeAvailable(Boolean(res?.available)))
      .catch(() => setNativeAvailable(false));
  }, []);

  const webSupported =
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  const isSupported = isNative() ? nativeAvailable : webSupported;

  const stopListening = useCallback(() => {
    void impactMedium();
    if (isNative()) {
      void CapSpeechRecognition.stop().catch(() => {});
      setListening(false);
      return;
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop error
    }
    setListening(false);
  }, []);

  const toggleListening = useCallback(() => {
    if (!isSupported) return;
    if (listening) {
      stopListening();
      return;
    }

    void impactMedium();

    if (isNative()) {
      setListening(true);
      void (async () => {
        try {
          const perm = await CapSpeechRecognition.checkPermissions();
          if (perm.speechRecognition !== 'granted') {
            const req = await CapSpeechRecognition.requestPermissions();
            if (req.speechRecognition !== 'granted') {
              setListening(false);
              return;
            }
          }
          const result = await CapSpeechRecognition.start({
            language: getSpeechLang(language),
            maxResults: 1,
            partialResults: false,
            popup: false,
          });
          const transcript = result?.matches?.[0]?.trim();
          if (transcript) {
            onTranscriptRef.current(transcript);
          }
        } catch {
          // Ignore cancellation or recognition timeout
        } finally {
          setListening(false);
        }
      })();
      return;
    }

    const SpeechRecCtor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecCtor) return;

    const rec: SpeechRecognitionLike = new SpeechRecCtor();
    rec.lang = getSpeechLang(language);
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.continuous = false;

    rec.onresult = (event) => {
      const parts: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        if (res?.[0]?.transcript) {
          parts.push(res[0].transcript.trim());
        }
      }
      const combined = parts.join(' ').trim();
      if (combined) {
        onTranscriptRef.current(combined);
      }
    };

    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);

    recognitionRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  }, [isSupported, language, listening, stopListening]);

  useEffect(() => {
    return () => {
      if (isNative()) {
        void CapSpeechRecognition.stop().catch(() => {});
        return;
      }
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup error
      }
    };
  }, []);

  return { isSupported, listening, toggleListening, stopListening };
}
