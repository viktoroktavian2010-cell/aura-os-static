/**
 * Aura's microphone. One recognizer for the whole app: starting a new session always
 * stops the previous one, so two screens can never listen at the same time.
 */
interface SpeechResultLike { isFinal?: boolean; 0: { transcript: string } }
interface SpeechEventLike { results: ArrayLike<SpeechResultLike>; resultIndex?: number }
interface RecognitionLike {
  lang: string; interimResults: boolean; maxAlternatives: number; continuous?: boolean;
  onspeechstart?: (() => void) | null;
  onresult: ((event: SpeechEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void; stop: () => void;
}
type RecognitionConstructor = new () => RecognitionLike;

export interface AuraVoiceSession {
  locale: 'ru' | 'uk' | 'en';
  onTranscript: (text: string) => void;
  onError: (message: string) => void;
  /** Always called exactly once when the session is over (result, error or manual stop). */
  onEnd: () => void;
}

const getConstructor = (): RecognitionConstructor | undefined => {
  const browser = window as Window & { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
};

async function verifyMicrophoneAccess(): Promise<void> {
  if (!navigator.mediaDevices?.getUserMedia) return;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  stream.getTracks().forEach(track => track.stop());
}

const explain = (code: string): string => {
  if (code === 'not-allowed' || code === 'service-not-allowed') return 'Доступ к микрофону запрещён. Разрешите микрофон для этого сайта в настройках браузера.';
  if (code === 'no-speech') return 'Не услышала голос. Нажмите на сферу и повторите команду.';
  if (code === 'audio-capture') return 'Микрофон не найден. Проверьте подключение.';
  if (code === 'network') return 'Нет связи с сервисом распознавания речи.';
  return `Ошибка распознавания речи: ${code}.`;
};

class AuraVoiceInput {
  private instance: RecognitionLike | null = null;
  private finish: (() => void) | null = null;

  isSupported(): boolean { return typeof window !== 'undefined' && Boolean(getConstructor()); }
  isListening(): boolean { return this.instance !== null; }

  /** Starts one command-length listening session. Returns false if the browser has no Web Speech API. */
  async start(session: AuraVoiceSession): Promise<boolean> {
    const Constructor = getConstructor();
    if (!Constructor) { session.onError('Распознавание речи не поддерживается этим браузером. Используйте текстовый ввод в разделе «Голос».'); session.onEnd(); return false; }
    this.stop();

    let instance: RecognitionLike;
    try {
      instance = new Constructor();
    } catch {
      session.onError('Не удалось запустить распознавание речи. Используйте текстовый ввод или повторите попытку.');
      session.onEnd();
      return false;
    }
    instance.lang = session.locale === 'en' ? 'en-US' : session.locale === 'uk' ? 'uk-UA' : 'ru-RU';
    instance.interimResults = false; instance.maxAlternatives = 1; instance.continuous = false;
    let ended = false;
    const finish = () => {
      if (ended) return;
      ended = true;
      if (this.instance === instance) { this.instance = null; this.finish = null; }
      window.dispatchEvent(new Event('aura:speech-end'));
      session.onEnd();
    };
    instance.onspeechstart = () => window.dispatchEvent(new Event('aura:speech-start'));
    instance.onresult = event => {
      const parts: string[] = [];
      for (let index = event.resultIndex ?? 0; index < event.results.length; index += 1) {
        const text = event.results[index]?.[0]?.transcript?.trim();
        if (text) parts.push(text);
      }
      const transcript = parts.join(' ').trim();
      if (transcript) session.onTranscript(transcript);
    };
    instance.onerror = event => { if (event.error !== 'aborted') session.onError(explain(event.error)); finish(); };
    instance.onend = finish;
    this.instance = instance; this.finish = finish;

    try {
      await verifyMicrophoneAccess();
      if (this.instance !== instance) return true; // stopped while the permission prompt was open
      instance.start();
      return true;
    } catch (error) {
      const denied = error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError');
      session.onError(denied ? 'Доступ к микрофону запрещён. Разрешите микрофон для этого сайта в настройках браузера.' : 'Микрофон недоступен. Проверьте подключение и разрешения.');
      finish();
      return false;
    }
  }

  stop(): void {
    const instance = this.instance; const finish = this.finish;
    if (!instance) return;
    try { instance.stop(); } catch { /* Already stopped. */ }
    finish?.();
  }
}

export const auraVoice = new AuraVoiceInput();
