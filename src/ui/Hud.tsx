import { createRoot } from 'react-dom/client'
import type { CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { motion, MotionConfig } from 'motion/react'
import { Lobby } from './Lobby'
import { MatchBoard, MatchPanel, type MatchActions } from './MatchHud'
import { Pause, Crosshair, Volume2, VolumeX, Gauge, MoveUpRight, Ruler, Star } from 'lucide-react'
import { swings, timingBands } from '../game/judge'
import { average, useGameUI, type Score } from './store'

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
          안타
          <b id="hits">
            {s.hits}/{s.atBats}
          </b>
        </span>
        <span>
          타율<b id="average">{average(s)}</b>
        </span>
        <span>
          정타<b id="perfect">{s.perfect}</b>
        </span>
      </div>
    </header>
  )
}
function timing({ timing: ms, grades }: Score) {
  if (ms === null || !grades) return '스윙 안 함'
  const { tier, label } = grades.timing
  if (ms === 0) return label
  // Weaker grades already name the side.
  const side = tier === 'perfect' || tier === 'good' ? (ms < 0 ? ' 빠름' : ' 늦음') : ''
  return label + ' · ' + Math.abs(ms) + ' ms' + side
}
function Message({ score: s }: { score: Score }) {
  let title = '',
    detail = ''
  const f = s.metrics
  if (s.stage === 'windup') {
    title = '투구 준비'
    detail = s.current!.left ? '좌완 투수' : '우완 투수'
  } else if (s.stage === 'analysis' || s.stage === 'flight') {
    if (f) {
      title =
        (s.perfectPerfect ? '퍼펙트-퍼펙트! · ' : s.best ? '정타! · ' : '') +
        (s.result.includes('아웃') ? '' : f.side + ' ') +
        s.result
      detail =
        (f.force && s.stage === 'analysis' ? '1루 포스아웃 · ' : '') +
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
        (s.grades ? ' · 타이밍 ' + s.grades.timing.label + ' · PCI ' + s.grades.pci.label : '')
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
function PreviousPitch({ previous: p }: { previous: NonNullable<Score['previous']> }) {
  const ms = p.timing
  return (
    <div id="previousPitch">
      <b>직전 투구</b>
      <span>
        {p.name} · {p.speed} km/h
      </span>
      <span>
        {ms === null ? '지켜봄' : ms === 0 ? '정확' : Math.abs(ms) + ' ms ' + (ms < 0 ? '빠름' : '늦음')}
      </span>
    </div>
  )
}

function Impact({ score: s }: { score: Score }) {
  const homer = s.result === '홈런'
  if (!s.metrics || !(s.perfectPerfect || s.best || homer)) return null
  return (
    <div className="impact" data-homer={homer} role="status">
      {s.perfectPerfect && <strong>PERFECT PERFECT</strong>}
      {homer ? (
        <strong>
          <Star fill="currentColor" size={18} /> HOME RUN
        </strong>
      ) : (
        !s.perfectPerfect && <strong>정타!</strong>
      )}
    </div>
  )
}

function Analysis({ score: s }: { score: Score }) {
  const pitch = s.current!,
    f = s.metrics,
    ms = s.timing
  const bands = timingBands(pitch.duration, s.timingWindow * swings[s.swingType].window)
  const meterPosition = (value: number) => 50 + 49 * Math.max(-1, Math.min(1, value / 140)) + '%'
  return (
    <div id="analysis" className={s.best ? 'perfect' : !f ? 'taken' : 'contact'}>
      <div>
        <b id="verdict">
          {s.best && !s.result.includes('아웃') ? '정타 · ' : ''}
          {s.result}
        </b>
        <small id="pitchInfo">
          {pitch.type.name} · {Math.round(pitch.kmh)} km/h
        </small>
      </div>
      <article>
        <b id="where" data-grade={s.perfectPerfect ? 'perfect' : undefined}>
          {s.perfectPerfect ? '퍼펙트-퍼펙트' : ms === null ? '지켜봄' : (f?.location ?? '접촉 없음')}
          {s.swingType !== 'normal' && ' · ' + swings[s.swingType].name}
        </b>
        <div>
          <small>
            <Gauge />
            타구속도
          </small>
          <output id="exit">{f ? Math.round(f.speed * 3.6) + ' km/h' : '—'}</output>
        </div>
        <div>
          <small>
            <MoveUpRight />
            발사각
          </small>
          <output id="angle">{f ? Math.round(f.angle) + '°' : '—'}</output>
        </div>
        <div>
          <small>
            <Ruler />
            비거리
          </small>
          <output id="carry">{f ? Math.round(f.carry) + ' m' : '—'}</output>
        </div>
      </article>
      <div>
        {s.grades && (
          <small>
            PCI{' '}
            <b id="pciGrade" data-grade={s.grades.pci.tier}>
              {s.grades.pci.label}
            </b>
          </small>
        )}
        <output id="timing" data-grade={s.grades?.timing.tier}>
          {timing(s)}
        </output>
      </div>
      <div id="meter" hidden={ms === null}>
        {(['good', 'perfect'] as const).map((tier) => (
          <i key={tier} className={tier} style={{ insetInline: meterPosition(-bands[tier]) }} />
        ))}
        <i id="needle" style={{ left: meterPosition(ms ?? 0) }} />
      </div>
      <div id="scale">
        <small>빠름</small>
        <small>적정 ±{Math.floor(bands.good)} ms</small>
        <small>늦음</small>
      </div>
    </div>
  )
}
type Actions = MatchActions & { start: () => void; pause: () => void }
function Hud(actions: Actions) {
  const { start, pause } = actions
  const match = useGameUI((s) => s.match)
  const score = useGameUI((s) => s.score)!
  const touch = useGameUI((s) => s.touch)
  const options = useGameUI((s) => s.options)
  const sound = useGameUI((s) => s.sound)
  const toggleSound = useGameUI((s) => s.toggleSound)
  const playing = score.stage !== 'idle' || !!match
  const controls = playing && (!match || (!match.bottom && match.phase === 'live' && !match.paused))
  return (
    <MotionConfig reducedMotion="user">
      <div
        className={(touch ? 'touch ' : '') + (playing ? 'playing' : 'idle')}
        data-phase={score.stage}
        data-left={options.leftSwing}
        style={
          {
            '--button-scale': options.buttonSize / 100,
            '--button-offset': options.buttonHeight + 'dvh',
          } as CSSProperties
        }
      >
        {match ? (
          <>
            <MatchBoard s={match} />
            <MatchPanel s={match} actions={actions} />
          </>
        ) : playing ? (
          <Scoreboard score={score} />
        ) : (
          <Lobby
            touch={touch}
            start={start}
            openMatch={actions.openMatch}
            openBullpen={actions.openBullpen}
          />
        )}
        {!match?.bullpen && (score.stage === 'analysis' || score.stage === 'flight') && (
          <>
            <Analysis score={score} />
            <Impact score={score} />
          </>
        )}
        {!match?.bullpen && score.stage !== 'idle' && !(match?.bottom && score.stage === 'windup') && (
          <Message score={score} />
        )}
        {!match?.bottom && score.stage === 'windup' && score.previous && (
          <PreviousPitch previous={score.previous} />
        )}
        <footer hidden={!controls}>클릭·Space 노말　/　Q 컨택　/　E·우클릭 파워</footer>
        <aside hidden={!controls}>
          <Crosshair size={24} />
          <span>PCI</span>
        </aside>
        <button id="pause" aria-label="일시정지" hidden={!playing} onClick={pause}>
          <Pause fill="currentColor" size={19} />
        </button>
        <button id="sound" aria-label="소리" aria-pressed={sound} onClick={toggleSound}>
          {sound ? <Volume2 size={20} /> : <VolumeX size={20} />}
        </button>
        {(['contact', 'power'] as const).map((type) => (
          <button key={type} id={type} className="swing-alt" data-swing={type} hidden={!controls}>
            {swings[type].name}
          </button>
        ))}
        <button id="swing" data-swing="normal" hidden={!controls}>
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
          노말
        </button>
      </div>
    </MotionConfig>
  )
}
export function mountHud(actions: Actions) {
  const root = createRoot(document.getElementById('root')!)
  flushSync(() => root.render(<Hud {...actions} />))
}
