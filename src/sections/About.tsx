import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { site } from '../content'
import { useBeforePaint } from '../engine/beforePaint'
import { drawLoop } from '../engine/loop'
import { onScroll } from '../engine/scroll'
import { useSupport } from '../engine/support'
import crossedUrl from '../scenes/hero/img/about-crossed.webp'
import firstUrl from '../scenes/hero/img/about-first.webp'
import { BigWord } from '../ui/BigWord'
import css from './About.module.css'
import filmUrl from './about/film.mp4'
import smallUrl from './about/film-small.mp4'
import webmUrl from './about/film-small.webm'
import { ARRIVED, CROSSED, CUES, LENGTH, rateAt } from './about/times'

/** a film that stands still for so many seconds, or never begins, does not hold back the words */
const PATIENCE = 1.5
/** phones, upright or sideways, get the small film */
const PHONE = { width: 820, height: 559 }
/** It plays once in a visit. Coming back from another page, everything is there. */
let seen = false

/** When something appears, in seconds of the film. Without a film everything is there from the start. */
const when = ([from, to]: readonly [number, number]) => ({ '--from': from, '--to': to }) as CSSProperties
const { heading, intro, study, studyShort, steps, photo } = site.about

interface Props {
  /** is as large as the film, and stands where he stands */
  him: RefObject<HTMLDivElement | null>
  /** his arms are crossed: the film has shown it, or there is no film */
  onCrossed: () => void
  /** the hero is there, so the film may be loaded */
  started: boolean
}

/**
 * He is the picture: straight lines go from him to the words. When the visitor arrives, a film plays once: he closes his
 * jacket and crosses his arms, and the lines appear while his arms settle. Then a photo takes the place of the film.
 */
export function About({ him, onCrossed, started }: Props) {
  const section = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const film = useRef<HTMLVideoElement>(null)
  const last = useRef<HTMLImageElement>(null)
  const { known, calm, saveData } = useSupport()
  const [over, setOver] = useState(() => seen)
  const [playing, setPlaying] = useState(false)
  const [source, setSource] = useState<string | null>(null)
  const plays = known && !calm && !saveData && !over
  /** how far About has stood already, in heights of the window */
  const way = () => -(section.current?.getBoundingClientRect().top ?? 1) / window.innerHeight

  // A visitor who begins in the middle of the page, or whose window is too small for him, finds everything in its place.
  useBeforePaint(() => {
    if (plays && (way() > ARRIVED || !last.current?.offsetParent)) setOver(true)
  }, [plays])

  // Without a film his arms are crossed from the start, also in the hero.
  useEffect(() => {
    if (known && !plays) onCrossed()
  }, [known, plays, onCrossed])

  useEffect(() => {
    if (!plays || !started) return
    const { clientWidth = 0, clientHeight = 0 } = stage.current ?? {}
    setSource(clientWidth > PHONE.width && clientHeight > PHONE.height ? filmUrl : smallUrl)
  }, [plays, started])

  useEffect(() => {
    const words = stage.current
    if (!plays || !words) return
    let on = false
    let rate = 1
    let time = 0
    let waited = 0
    let end = false
    const loop = drawLoop((seconds) => {
      const video = film.current
      if (!on) return false
      const now = video?.currentTime ?? 0
      waited = now === time ? waited + seconds : 0
      time = now
      // Once the words are there they stay, also if the film comes after all.
      end ||= !!video?.error || !!video?.ended || time >= LENGTH || waited > PATIENCE
      if (end) video?.pause()
      words.style.setProperty('--t', String(end ? LENGTH : time))
      if (end || time > CROSSED) onCrossed()
      if (end && last.current?.complete) {
        // A photo that cannot be loaded does not take the place of the film.
        if (last.current.naturalWidth) {
          seen = true
          setOver(true)
        }
        return false
      }
      if (video && time) video.style.visibility = 'visible'
      if (video && video.playbackRate !== rate) video.playbackRate = rate
      return true
    })
    words.style.setProperty('--t', '0')
    const stop = onScroll(({ height }) => {
      rate = rateAt(way())
      if (on || way() < ARRIVED || words.getBoundingClientRect().bottom < height / 2) return
      on = true
      setPlaying(true)
      film.current?.play().catch(() => {}) // not allowed: then the photo comes after a moment
      loop.poke()
    })
    return () => {
      stop()
      loop.stop()
      words.style.removeProperty('--t')
    }
  }, [plays, onCrossed])

  // The film was not loaded yet when the visitor arrived.
  useEffect(() => {
    if (playing && source) film.current?.play().catch(() => {})
  }, [playing, source])

  return (
    <section id="about" ref={section} className={css.run} aria-labelledby="about-heading">
      <div ref={stage} className={css.stage} data-film={plays ? (playing ? 'playing' : 'waiting') : 'over'}>
        <div ref={him} className={css.him}>
          {plays && <img className={css.first} src={firstUrl} alt="" />}
          {plays && source && (
            <video ref={film} className={css.film} muted playsInline preload="auto" aria-hidden="true" tabIndex={-1}>
              <source src={source} type="video/mp4" />
              <source src={webmUrl} type="video/webm" />
            </video>
          )}
          {/* sync: it takes the place of the film in the same picture */}
          <img ref={last} className={css.crossed} src={crossedUrl} alt={photo} width={1260} height={2016} loading="lazy" decoding="sync" />
        </div>
        <div className={css.words}>
          <div className={css.start} style={when(CUES.start)}>
            <h2 id="about-heading">{heading}</h2>
            <p>{intro}</p>
            <p className={css.small}>{studyShort}</p>
          </div>
          <ul className={css.steps}>
            {steps.map(({ word, text, short }) => (
              <li key={word} data-word={word} style={when(CUES.words[word])}>
                <h3>
                  <BigWord>{word}</BigWord>
                </h3>
                <p className={css.long}>{text}</p>
                <p className={css.short}>{short}</p>
              </li>
            ))}
          </ul>
          <p className={css.study} style={when(CUES.study)}>
            {study.map((line) => (
              <span key={line}>{line} </span>
            ))}
          </p>
          {CUES.lines.map((cue, i) => (
            <i key={i} className={css.line} style={when(cue)} />
          ))}
        </div>
      </div>
    </section>
  )
}
