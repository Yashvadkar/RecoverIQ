import * as React from "react"

interface SpeechRecognitionInstance {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((ev: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechCtor = new () => SpeechRecognitionInstance

const LANGUAGES = [
  { code: "en-IN", label: "English (India)", short: "en" },
  { code: "hi-IN", label: "Hindi (भारत)", short: "hi" },
  { code: "mr-IN", label: "Marathi (मराठी)", short: "mr" },
  { code: "ta-IN", label: "Tamil (தமிழ்)", short: "ta" },
]

export function inferSentiment(text: string): -1 | 0 | 1 {
  const lower = text.toLowerCase()
  const posWords = ["agreed", "pay", "confirm", "tomorrow", "upi", "clear", "settled", "will pay", "ho", "karunga", "bharna"]
  const negWords = ["refused", "dispute", "medical", "loss", "nahi", "band", "delayed", "cannot", "job loss", "warning"]
  if (negWords.some((w) => lower.includes(w))) return -1
  if (posWords.some((w) => lower.includes(w))) return 1
  return 0
}

export function VoiceNoteForm({
  onSubmitNote,
}: {
  onSubmitNote: (input: { body: string; language: string; source: "typed" | "voice"; sentiment: -1 | 0 | 1 }) => Promise<void>
}) {
  const speechCtor =
    typeof window !== "undefined"
      ? ((window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor }).SpeechRecognition ??
        (window as unknown as { webkitSpeechRecognition?: SpeechCtor }).webkitSpeechRecognition)
      : undefined

  const [language, setLanguage] = React.useState("en-IN")
  const [body, setBody] = React.useState("")
  const [source, setSource] = React.useState<"typed" | "voice">("typed")
  const [sentimentOverride, setSentimentOverride] = React.useState<-1 | 0 | 1 | null>(null)
  const [listening, setListening] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null)
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null)
  const recRef = React.useRef<SpeechRecognitionInstance | null>(null)

  React.useEffect(() => {
    return () => {
      try {
        recRef.current?.stop()
      } catch {
        // ignore inactive cleanup
      }
    }
  }, [])

  const detectedSentiment = sentimentOverride ?? inferSentiment(body)

  const stopVoice = () => {
    try {
      recRef.current?.stop()
    } catch {
      // ignore stop error
    }
    setListening(false)
  }

  const startVoice = () => {
    if (!speechCtor) return
    const rec = new speechCtor()
    rec.lang = language
    rec.interimResults = false
    rec.continuous = false
    rec.onresult = (ev) => {
      const text = ev.results?.[0]?.[0]?.transcript ?? ""
      if (text) {
        setBody((prev) => (prev ? `${prev} ${text}` : text))
        setSource("voice")
      }
    }
    rec.onerror = () => setListening(false)
    rec.onend = () => setListening(false)
    recRef.current = rec
    setListening(true)
    rec.start()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!body.trim()) return
    setSaving(true)
    setStatusMsg(null)
    setErrorMsg(null)
    try {
      const langObj = LANGUAGES.find((l) => l.code === language)
      await onSubmitNote({
        body: body.trim(),
        language: langObj?.short ?? "en",
        source,
        sentiment: detectedSentiment,
      })
      setBody("")
      setSentimentOverride(null)
      setSource("typed")
      setStatusMsg("Borrower statement saved.")
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save borrower note")
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rq-card" style={{ display: "grid", gap: "0.7rem", background: "var(--rq-page)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
        <strong style={{ fontSize: "0.9rem" }}>Multilingual Borrower Statement (STT + Typed)</strong>
        <span className="rq-pill">
          {speechCtor ? (listening ? "Listening..." : "Voice Ready") : "Typed Fallback Active"}
        </span>
      </div>

      <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center" }}>
        <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.82rem" }}>
          <span>Language</span>
          <select value={language} onChange={(e) => setLanguage(e.target.value)}>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className="rq-btn"
          disabled={!speechCtor}
          onClick={listening ? stopVoice : startVoice}
        >
          {listening ? "Stop Mic" : "Voice Dictate"}
        </button>

        <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.82rem" }}>
          <span>Sentiment</span>
          <select
            aria-label="Sentiment"
            value={detectedSentiment}
            onChange={(e) => setSentimentOverride(Number(e.target.value) as -1 | 0 | 1)}
          >
            <option value={1}>+1 Constructive</option>
            <option value={0}>0 Neutral</option>
            <option value={-1}>-1 Distressed / Dispute</option>
          </select>
        </label>
      </div>

      <label style={{ display: "grid", gap: "0.3rem", fontSize: "0.82rem" }}>
        <span>Borrower Statement</span>
        <textarea
          aria-label="Borrower Statement"
          rows={3}
          required
          value={body}
          onChange={(e) => {
            setBody(e.target.value)
            if (source !== "voice") setSource("typed")
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.currentTarget.form?.requestSubmit()
            }
          }}
          placeholder="Record reason for non-payment, payment commitment date, or dispute..."
        />
      </label>

      {statusMsg ? <div className="rq-pill rq-pill-good">{statusMsg}</div> : null}
      {errorMsg ? <div role="alert" className="rq-pill rq-pill-bad">{errorMsg}</div> : null}

      <div>
        <button type="submit" disabled={saving || !body.trim()} className="rq-btn rq-btn-primary">
          {saving ? "Saving..." : "Save Note"}
        </button>
      </div>
    </form>
  )
}
