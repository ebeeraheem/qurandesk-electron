import { useEffect, useRef } from 'react'
import { handleEnded, maybePersist, persistNow, setAudioElement, togglePlay } from '../audioEngine'
import { usePlayerStore } from '../stores/player'

/** Input types that take no typed text, so Space is free for the shortcut. */
const NON_TEXT_INPUT_TYPES = new Set(['range', 'checkbox', 'radio', 'button', 'submit', 'reset'])

/** True when the key event's target is somewhere the user types text. */
function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target instanceof HTMLInputElement) return !NON_TEXT_INPUT_TYPES.has(target.type)
  return target instanceof HTMLTextAreaElement || target.isContentEditable
}

/**
 * Mounts a single hidden `<audio>` element at the app root and binds its
 * events back into the player store + persistence.
 */
export default function AudioEngine(): React.JSX.Element {
  const ref = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    setAudioElement(ref.current)
    return () => setAudioElement(null)
  }, [])

  // Belt-and-braces: write playback state once more when the window is closing.
  useEffect(() => {
    const onUnload = (): void => persistNow()
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [])

  // Global shortcut: Space toggles play/pause when a track is loaded, wherever
  // the focus is. A surah row, like any button, keeps focus after a click, so
  // leaving Space to the focused control would replay that row instead.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.code !== 'Space') return

      // Typing a space (the reciter search) and answering an open confirmation
      // dialog keep their native behaviour.
      if (isTextEntry(e.target)) return
      if (document.querySelector('[role="alertdialog"]')) return

      // Only act when a track is actually loaded.
      if (!usePlayerStore.getState().current) return

      // Stops the focused control from being clicked and the page from scrolling.
      e.preventDefault()
      if (e.repeat) return // holding the key down toggles once
      togglePlay()
    }
    globalThis.addEventListener('keydown', onKeyDown)
    return () => globalThis.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <audio
      ref={ref}
      preload="metadata"
      onLoadedMetadata={(e) => {
        usePlayerStore.setState({
          duration: e.currentTarget.duration,
          status: e.currentTarget.paused ? 'paused' : 'playing'
        })
      }}
      onPlay={() => {
        usePlayerStore.setState({ status: 'playing', errorMessage: null })
        persistNow()
      }}
      onPause={() => {
        // `ended` fires before `pause`; don't clobber the ended status.
        if (usePlayerStore.getState().status !== 'ended') {
          usePlayerStore.setState({ status: 'paused' })
        }
        persistNow()
      }}
      onTimeUpdate={(e) => {
        usePlayerStore.setState({ position: e.currentTarget.currentTime })
        maybePersist()
      }}
      onEnded={() => {
        usePlayerStore.setState({ status: 'ended' })
        persistNow()
        handleEnded()
      }}
      onError={() =>
        usePlayerStore.setState({
          status: 'error',
          errorMessage: 'Audio failed to load.'
        })
      }
    >
      <track kind="captions" />
    </audio>
  )
}
