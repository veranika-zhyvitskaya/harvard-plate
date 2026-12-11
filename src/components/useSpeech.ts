// Голосовой ввод через Web Speech API (tech-spec, раздел 10). На iPhone (Safari) обычно недоступен — кнопка скрывается.
import { useRef, useState } from 'react'

interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}

type Ctor = new () => SpeechRecognitionLike
const SR: Ctor | undefined =
  typeof window !== 'undefined'
    ? ((window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: Ctor }).webkitSpeechRecognition)
    : undefined

export const speechSupported = Boolean(SR)

export function useSpeech(onText: (text: string) => void, onStart?: () => void) {
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const rec = useRef<SpeechRecognitionLike | null>(null)

  function start() {
    if (!SR) return
    setError(null)
    onStart?.()
    const r = new SR()
    r.lang = 'ru-RU'
    r.interimResults = true
    r.continuous = false
    r.onresult = (e) => {
      const text = Array.from(e.results).map((res) => res[0].transcript).join(' ')
      onText(text)
    }
    r.onerror = (e) => {
      setError(e.error === 'not-allowed' ? 'Нет доступа к микрофону. Разрешите его в настройках браузера.' : 'Не удалось распознать речь. Попробуйте ещё раз или введите текстом.')
    }
    r.onend = () => setListening(false)
    rec.current = r
    setListening(true)
    r.start()
  }

  function stop() {
    rec.current?.stop()
  }

  return { listening, error, start, stop, supported: speechSupported }
}
