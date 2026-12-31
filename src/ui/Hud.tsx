import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { motion, MotionConfig } from 'motion/react'
import { Lobby } from './Lobby'
import { Pause, Crosshair, Volume2, VolumeX } from 'lucide-react'
import { useGameUI, type Score } from './store'
import { goodTiming } from '../game/session'

function Scoreboard({ score: s }: { score: Score }) {
  return (
    <header>
      <nav id="score">
        <div className="appearance">
          <b id="ab">{s.atBat}</b>타석
        </div>
        <div className="lights">
          {(['balls', 'strikes'] as const).map((k, i) => (
            <div key={k} id={k} aria-label={(i ? '스트라이크 ' : '볼 ') + s.displayCount[k]}>
              {i ? 'S' : 'B'}
              {Array.from({ length: i ? 2 : 3 }, (_, j) => (
                <i key={j} className={j < s.displayCount[k] ? 'lit' : ''} />
              ))}
            </div>
          ))}
        </div>
      </nav>
      <div className="stats">
        <span>
          투구<b id="count">{s.total}</b>
        </span>
        <span>
          컨택<b id="hits">{s.hits}</b>
        </span>
        <span>
          정타<b id="perfect">{s.perfect}</b>
        </span>
      </div>
    </header>
  )
}
function timing(ms: number | null) {
  return ms === null
    ? '스윙 안 함'
    : ms === 0
      ? '타이밍 일치'
      : Math.abs(ms) + ' ms ' + (ms < 0 ? '빠름' : '늦음')
}
function Message({ score: s }: { score: Score }) {
  let title = '',
    detail = ''
  const f = s.metrics
  if (s.stage === 'windup') title = '투구 준비'
  else if (s.stage === 'analysis') {
    if (f) {
      title = (s.best ? '정타! · ' : '') + f.side + ' ' + s.result
      detail =
        Math.round(f.speed * 3.6) +
        ' km/h · ' +
        Math.round(f.angle) +
        '° · 비거리 ' +
        Math.round(f.carry) +
        ' m'
    } else {
      title = s.result
      detail =
        s.current!.type.name +
        (s.timing === null
          ? ''
          : ' · ' + (Math.abs(s.timing) <= goodTiming ? '좋은 타이밍' : timing(s.timing)))
    }
  }
  return (
    <section aria-live="polite" data-stage={s.stage}>
      <motion.h2 key={title} initial={{ y: 4 }} animate={{ y: 0 }} transition={{ duration: 0.14 }}>
        {title}
      </motion.h2>
      <p>{detail}</p>
    </section>
  )
}
function Analysis({ score: s }: { score: Score }) {
  const pitch = s.current!,
    f = s.metrics,
    ms = s.timing
  const error = Math.abs(ms ?? 0)
  const grade =
    ms === null
      ? undefined
      : error <= 12
        ? '정확'
        : error <= goodTiming
          ? '좋음'
          : ms < 0
            ? '빠름'
            : '늦음'
  return (
    <div id="analysis" className={s.best ? 'perfect' : !f ? 'taken' : 'contact'}>
      <div>
        <b id="verdict">
          {s.best ? '정타 · ' : ''}
          {f ? f.side + ' ' : ''}
          {s.result}
        </b>
        <small id="pitchInfo">
          {pitch.type.name} · {Math.round(pitch.kmh)} km/h
        </small>
      </div>
      <svg viewBox="8 8 104 104" className="float-left" aria-label="연두색 PCI와 빨간 공의 통과 위치">
        <path
          d="M34 26H86V94H34Z M51.33 26V94 M68.67 26V94 M34 48.67H86 M34 71.33H86"
          fill="#20334c"
          stroke="#91a8bd"
        />
        <path
          id="aim"
          transform={'translate(' + (60 + s.aim.x * 26) + ' ' + (60 + s.aim.y * 26) + ')'}
          d="M-6 -8 C-17 -6 -17 6 -6 8 M6 -8 C17 -6 17 6 6 8 M-14 0H-10 M14 0H10"
          fill="none"
          stroke="#d3ff58"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle
          id="spot"
          cx={60 + pitch.tx * 26}
          cy={60 + pitch.ty * 26}
          r="4.4"
          fill="#ff543e"
          stroke="white"
          strokeWidth="1.5"
        />
      </svg>
      <article>
        <b id="where">{ms === null ? '지켜봄' : (f?.location ?? '접촉 없음')}</b>
        <div>
          <small>타구속도</small>
          <output id="exit">{f ? Math.round(f.speed * 3.6) + ' km/h' : '—'}</output>
        </div>
        <div>
          <small>발사각</small>
          <output id="angle">{f ? Math.round(f.angle) + '°' : '—'}</output>
        </div>
        <div>
          <small>비거리</small>
          <output id="carry">{f ? Math.round(f.carry) + ' m' : '—'}</output>
        </div>
      </article>
      <div className="clear-both">
        <small>
          <b>○ PCI</b>　<i className="text-[#ff795d]">● 공</i>
        </small>
        <output id="timing" data-grade={grade}>
          {ms !== null && error <= goodTiming ? grade + ' · ' : ''}
          {timing(ms)}
        </output>
      </div>
      <div id="meter" hidden={ms === null}>
        <i id="needle" style={{ left: 50 + 49 * Math.max(-1, Math.min(1, (ms ?? 0) / 140)) + '%' }} />
      </div>
      <div id="scale">
        <small>빠름</small>
        <small>기준 시점</small>
        <small>늦음</small>
      </div>
    </div>
  )
}
type Actions = { start: () => void; pause: () => void }
function Hud({ start, pause }: Actions) {
  const score = useGameUI((s) => s.score)!
  const touch = useGameUI((s) => s.touch)
  const sound = useGameUI((s) => s.sound)
  const toggleSound = useGameUI((s) => s.toggleSound)
  const playing = score.stage !== 'idle'
  return (
    <MotionConfig reducedMotion="user">
      <div className={(touch ? 'touch ' : '') + (playing ? 'playing' : 'idle')}>
        {playing ? <Scoreboard score={score} /> : <Lobby touch={touch} start={start} />}
        {score.stage === 'analysis' && <Analysis score={score} />}
        {playing && <Message score={score} />}
        <footer>마우스 이동 · PCI　 /　 클릭 또는 Space · 스윙</footer>
        <aside>
          <Crosshair size={24} />
          <span>PCI</span>
        </aside>
        <button id="pause" aria-label="일시정지" hidden={!playing} onClick={pause}>
          <Pause fill="currentColor" size={19} />
        </button>
        <button id="sound" aria-label="소리" aria-pressed={sound} onClick={toggleSound}>
          {sound ? <Volume2 size={20} /> : <VolumeX size={20} />}
        </button>
        <button id="swing" hidden={!playing}>
          <svg width="34" height="31" viewBox="0 0 36 32" aria-hidden="true">
            <path
              fill="currentColor"
              d="M5 25L11 31L13 29L11 27L16 22L31 11Q36 6 32 3Q29 0 25 4L13 20L9 25L7 23Z"
            />
            <path
              d="M4 19Q3 7 18 4M8 15Q9 11 13 9"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          스윙
        </button>
      </div>
    </MotionConfig>
  )
}
export function mountHud(actions: Actions) {
  const root = createRoot(document.getElementById('root')!)
  flushSync(() => root.render(<Hud {...actions} />))
}
