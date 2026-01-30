import { useState, useEffect, useRef, useCallback } from 'react'
import * as pdfjsLib from 'pdfjs-dist'
import './App.css'

// Set up PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`

// Calculate OVP (Optimal Viewing Position) - the pivot point where eyes naturally focus
// Research shows this is slightly left of center, around 25-30% into the word
function getOVPPosition(word) {
  if (!word) return { before: '', pivot: '', after: '' }

  const len = word.length
  let pivotIndex

  // OVP calculation based on word length (Spritz-style algorithm)
  if (len === 1) pivotIndex = 0
  else if (len <= 3) pivotIndex = 1
  else if (len <= 5) pivotIndex = 1
  else if (len <= 7) pivotIndex = 2
  else if (len <= 9) pivotIndex = 2
  else if (len <= 13) pivotIndex = 3
  else pivotIndex = 4

  return {
    before: word.slice(0, pivotIndex),
    pivot: word[pivotIndex] || '',
    after: word.slice(pivotIndex + 1)
  }
}

// Smart delay - add extra time for punctuation and long words
function getWordDelay(word, baseMs) {
  let multiplier = 1

  // Longer words need more time
  if (word.length > 8) multiplier += 0.3
  if (word.length > 12) multiplier += 0.2

  // Punctuation needs pause for comprehension
  if (/[.!?]$/.test(word)) multiplier += 0.8
  if (/[,;:]$/.test(word)) multiplier += 0.4
  if (/["']$/.test(word)) multiplier += 0.2

  return baseMs * multiplier
}

function App() {
  const [text, setText] = useState('')
  const [words, setWords] = useState([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [wpm, setWpm] = useState(300)
  const [view, setView] = useState('input')
  const [isLoading, setIsLoading] = useState(false)

  const timeoutRef = useRef(null)
  const fileInputRef = useRef(null)
  const wordsRef = useRef([])
  const indexRef = useRef(0)
  const playingRef = useRef(false)
  const wpmRef = useRef(300)

  // Keep refs in sync
  useEffect(() => {
    wordsRef.current = words
  }, [words])

  useEffect(() => {
    indexRef.current = currentIndex
  }, [currentIndex])

  useEffect(() => {
    playingRef.current = isPlaying
  }, [isPlaying])

  useEffect(() => {
    wpmRef.current = wpm
  }, [wpm])

  // Parse text into words
  const parseText = useCallback((inputText) => {
    const parsed = inputText
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .filter(word => word.length > 0)
    setWords(parsed)
    wordsRef.current = parsed
    setCurrentIndex(0)
    indexRef.current = 0
    return parsed
  }, [])

  // Advance to next word with smart timing
  const advanceWord = useCallback(() => {
    if (!playingRef.current) return

    const nextIndex = indexRef.current + 1

    if (nextIndex >= wordsRef.current.length) {
      setIsPlaying(false)
      playingRef.current = false
      return
    }

    setCurrentIndex(nextIndex)
    indexRef.current = nextIndex

    // Schedule next word with smart delay
    const baseMs = 60000 / wpmRef.current
    const nextWord = wordsRef.current[nextIndex]
    const delay = getWordDelay(nextWord, baseMs)

    timeoutRef.current = setTimeout(advanceWord, delay)
  }, [])

  // Start playback
  const startPlayback = useCallback(() => {
    if (wordsRef.current.length === 0) return

    setIsPlaying(true)
    playingRef.current = true

    const baseMs = 60000 / wpmRef.current
    const currentWord = wordsRef.current[indexRef.current]
    const delay = getWordDelay(currentWord, baseMs)

    timeoutRef.current = setTimeout(advanceWord, delay)
  }, [advanceWord])

  // Stop playback
  const stopPlayback = useCallback(() => {
    setIsPlaying(false)
    playingRef.current = false
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }, [])

  // Toggle play/pause
  const togglePlay = useCallback(() => {
    if (playingRef.current) {
      stopPlayback()
    } else {
      // If at end, restart
      if (indexRef.current >= wordsRef.current.length - 1) {
        setCurrentIndex(0)
        indexRef.current = 0
      }
      startPlayback()
    }
  }, [startPlayback, stopPlayback])

  // Reset to beginning
  const reset = useCallback(() => {
    stopPlayback()
    setCurrentIndex(0)
    indexRef.current = 0
  }, [stopPlayback])

  // Back to input view
  const backToInput = useCallback(() => {
    stopPlayback()
    setView('input')
    setCurrentIndex(0)
    indexRef.current = 0
  }, [stopPlayback])

  // Handle file upload
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsLoading(true)

    try {
      if (file.type === 'application/pdf') {
        const arrayBuffer = await file.arrayBuffer()
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise
        let fullText = ''

        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i)
          const textContent = await page.getTextContent()
          const pageText = textContent.items.map(item => item.str).join(' ')
          fullText += pageText + ' '
        }

        setText(fullText.trim())
        parseText(fullText.trim())
      } else {
        const content = await file.text()
        setText(content)
        parseText(content)
      }
    } catch (err) {
      console.error('Error reading file:', err)
      alert('Error reading file')
    }

    setIsLoading(false)
    // Reset file input so same file can be re-uploaded
    e.target.value = ''
  }

  // Start reading - go to reader view and auto-start
  const startReading = () => {
    if (!text.trim()) return

    const parsedWords = parseText(text)
    if (parsedWords.length > 0) {
      setView('reader')
      // Auto-start after a brief delay for the view to render
      setTimeout(() => {
        startPlayback()
      }, 300)
    }
  }

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (view !== 'reader') return

      switch (e.code) {
        case 'Space':
          e.preventDefault()
          togglePlay()
          break
        case 'ArrowLeft':
          e.preventDefault()
          stopPlayback()
          setCurrentIndex(prev => {
            const newIndex = Math.max(0, prev - 1)
            indexRef.current = newIndex
            return newIndex
          })
          break
        case 'ArrowRight':
          e.preventDefault()
          stopPlayback()
          setCurrentIndex(prev => {
            const newIndex = Math.min(wordsRef.current.length - 1, prev + 1)
            indexRef.current = newIndex
            return newIndex
          })
          break
        case 'ArrowUp':
          e.preventDefault()
          setWpm(prev => {
            const newWpm = Math.min(1000, prev + 25)
            wpmRef.current = newWpm
            return newWpm
          })
          break
        case 'ArrowDown':
          e.preventDefault()
          setWpm(prev => {
            const newWpm = Math.max(50, prev - 25)
            wpmRef.current = newWpm
            return newWpm
          })
          break
        case 'Escape':
          backToInput()
          break
        case 'KeyR':
          e.preventDefault()
          reset()
          break
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [view, togglePlay, stopPlayback, backToInput, reset])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }
    }
  }, [])

  const currentWord = words[currentIndex] || ''
  const { before, pivot, after } = getOVPPosition(currentWord)
  const progress = words.length > 1 ? (currentIndex / (words.length - 1)) * 100 : 0

  // INPUT VIEW
  if (view === 'input') {
    return (
      <div className="container">
        <header className="header">
          <h1 className="title">
            <span className="title-accent">RSVP</span>
            <span className="title-main">Speed Reader</span>
          </h1>
          <p className="subtitle">Upload a PDF or paste text to begin</p>
        </header>

        <div className="input-section">
          <div className="upload-zone" onClick={() => fileInputRef.current?.click()}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.md"
              onChange={handleFileUpload}
              className="file-input"
            />
            <div className="upload-icon">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
            </div>
            <span className="upload-text">
              {isLoading ? 'Loading...' : 'Drop PDF or text file here'}
            </span>
            <span className="upload-hint">or click to browse</span>
          </div>

          <div className="divider">
            <span>or paste text below</span>
          </div>

          <textarea
            className="text-input"
            placeholder="Paste your text here..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={8}
          />

          <button
            className="start-button"
            onClick={startReading}
            disabled={!text.trim()}
          >
            <span>Start Reading</span>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="5 3 19 12 5 21 5 3" fill="currentColor" />
            </svg>
          </button>
        </div>

        <footer className="footer">
          <p>Keyboard shortcuts in reader mode</p>
          <div className="shortcuts">
            <span><kbd>Space</kbd> Play/Pause</span>
            <span><kbd>←</kbd><kbd>→</kbd> Navigate</span>
            <span><kbd>↑</kbd><kbd>↓</kbd> Speed</span>
            <span><kbd>R</kbd> Reset</span>
          </div>
        </footer>
      </div>
    )
  }

  // READER VIEW
  return (
    <div className="reader-container">
      <button className="back-button" onClick={backToInput}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="19" y1="12" x2="5" y2="12" />
          <polyline points="12 19 5 12 12 5" />
        </svg>
        <span>Back</span>
      </button>

      <div className="reader-display">
        <div className="word-container">
          <div className="focus-guides">
            <div className="guide-line left" />
            <div className="guide-line right" />
          </div>
          <div className="word-wrapper">
            <span className="word-before">{before}</span>
            <span className="word-pivot">{pivot}</span>
            <span className="word-after">{after}</span>
          </div>
          <div className="focus-marker" />
        </div>
      </div>

      <div className="controls">
        <div className="progress-section">
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
          <div className="progress-info">
            <span>{currentIndex + 1} / {words.length}</span>
            <span>{Math.round(progress)}%</span>
          </div>
        </div>

        <div className="playback-controls">
          <button className="control-button" onClick={reset} title="Reset (R)">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="1 4 1 10 7 10" />
              <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
            </svg>
          </button>

          <button
            className="control-button nav"
            onClick={() => {
              stopPlayback()
              setCurrentIndex(prev => {
                const newIndex = Math.max(0, prev - 1)
                indexRef.current = newIndex
                return newIndex
              })
            }}
            title="Previous (←)"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="19 20 9 12 19 4 19 20" fill="currentColor" />
              <line x1="5" y1="19" x2="5" y2="5" />
            </svg>
          </button>

          <button className="play-button" onClick={togglePlay} title="Play/Pause (Space)">
            {isPlaying ? (
              <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" />
                <rect x="14" y="4" width="4" height="16" />
              </svg>
            ) : (
              <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
            )}
          </button>

          <button
            className="control-button nav"
            onClick={() => {
              stopPlayback()
              setCurrentIndex(prev => {
                const newIndex = Math.min(words.length - 1, prev + 1)
                indexRef.current = newIndex
                return newIndex
              })
            }}
            title="Next (→)"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="5 4 15 12 5 20 5 4" fill="currentColor" />
              <line x1="19" y1="5" x2="19" y2="19" />
            </svg>
          </button>
        </div>

        <div className="speed-control">
          <label className="speed-label">WPM</label>
          <input
            type="range"
            min="50"
            max="1000"
            step="25"
            value={wpm}
            onChange={(e) => {
              const newWpm = Number(e.target.value)
              setWpm(newWpm)
              wpmRef.current = newWpm
            }}
            className="speed-slider"
          />
          <span className="speed-value">{wpm}</span>
        </div>
      </div>
    </div>
  )
}

export default App
