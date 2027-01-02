import { useEffect, useRef, useState } from 'react'
import { Crosshair, ChevronRight, Trophy } from 'lucide-react'
import type { MatchScore } from '../game/match'
import { types, levels, releaseWindows } from '../game/practice'
import { useGameUI } from './store'
import './match.css'

export type MatchActions = {
  openMatch: () => void
  openBullpen: () => void
  exit: () => void
  proceed: () => void
  clock: () => number
  releasePitch: () => void
  pitch: (type: number, cell: number) => void
}
const half = (s: MatchScore) => s.inning + '회' + (s.bottom ? '말' : '초')
const teams = ['나', 'CPU']
function Bases({ mask }: { mask: number }) {
  return (
    <div
      className="diamond"
      aria-label={
        mask ? [1, 2, 3].filter((i) => mask & (1 << (i - 1))).join('·') + '루 주자' : '주자 없음'
      }
    >
      {[2, 3, 1].map((i) => (
        <i key={i} data-base={i} className={mask & (1 << (i - 1)) ? 'occupied' : ''} />
      ))}
    </div>
  )
}
export function MatchBoard({ s }: { s: MatchScore }) {
  if (s.bullpen)
    return (
      <div className="matchBoard bullpenBoard">
        <b>투수 연습</b>
        <span>{s.bullpen.completed}구</span>
        <span>스트라이크 {s.bullpen.strikes}</span>
        <span>완벽 {s.bullpen.perfect}</span>
      </div>
    )
  return (
    <div className="matchBoard">
      <div className="teams">
        {teams.map((name, i) => (
          <div key={name} data-batting={i === Number(s.bottom)}>
            {name}
            <b>{s.runs[i]}</b>
          </div>
        ))}
      </div>
      <div className="inning">
        <b>{half(s)}</b>
        <small>
          {s.bottom ? '투구' : '타격'} · {s.order[Number(s.bottom)]}번
        </small>
      </div>
      <Bases mask={s.bases} />
      <div className="counts">
        {[
          ['B', s.count.balls],
          ['S', s.count.strikes],
          ['O', s.outs],
        ].map(([name, n], i) => (
          <div key={name}>
            {name}
            {Array.from({ length: i === 0 ? 3 : 2 }, (_, j) => (
              <i key={j} data-on={j < Number(n)} />
            ))}
          </div>
        ))}
      </div>
      <div className="pitches">
        <b>{s.pitchCount}</b>구
      </div>
      {s.phase === 'live' && s.scored > 0 && (
        <span className="runNotice" role="status">
          +{s.scored}점
        </span>
      )}
    </div>
  )
}
function Lines({ s }: { s: MatchScore }) {
  const innings = Array.from({ length: Math.max(9, s.inning) }, (_, i) => i)
  return (
    <div className="lineScroll">
      <table>
        <thead>
          <tr>
            <th>팀</th>
            {innings.map((i) => (
              <th key={i}>{i + 1}</th>
            ))}
            <th>R</th>
            <th>H</th>
          </tr>
        </thead>
        <tbody>
          {teams.map((name, t) => (
            <tr key={name}>
              <th>{name}</th>
              {innings.map((i) => (
                <td key={i}>
                  {s.lines[t][i] ?? (s.phase === 'final' && t === 1 && i === s.inning - 1 ? 'X' : '·')}
                </td>
              ))}
              <td>{s.runs[t]}</td>
              <td>{s.hits[t]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function PitchCall({ s, pitch }: { s: MatchScore; pitch: MatchActions['pitch'] }) {
  const [type, pick] = useState(s.lastType < 0 ? 0 : s.lastType)
  const [cell, aim] = useState(s.bullpen?.cell ?? 12)
  const p = types[type]
  return (
    <div className="pitchCard">
      <div className="callHead">
        <b>투구 선택</b>
        <small>{s.last || (s.bullpen ? '초록 구간에서 탭 · Space' : '바깥 칸은 유인구')}</small>
      </div>
      <div className="callBody">
        <div className="pitchTypes">
          {types.map((p, i) => (
            <button key={p.name} aria-pressed={i === type} onClick={() => pick(i)}>
              {p.name}
              <small>
                {p.min}–{p.max}
              </small>
            </button>
          ))}
        </div>
        <div className="pitchGrid" aria-label="투구 코스">
          {Array.from({ length: 25 }, (_, i) => {
            const x = i % 5,
              y = Math.floor(i / 5)
            return (
              <button
                key={i}
                aria-label={
                  ['높은 볼', '높게', '중간', '낮게', '낮은 볼'][y] +
                  ' ' +
                  ['왼쪽 볼', '왼쪽', '중앙', '오른쪽', '오른쪽 볼'][x]
                }
                className={x > 0 && x < 4 && y > 0 && y < 4 ? 'inside' : ''}
                aria-pressed={i === cell}
                onClick={() => aim(i)}
              >
                {i === cell && <Crosshair size={19} />}
              </button>
            )
          })}
        </div>
      </div>
      <button id="throwPitch" className="primary" onClick={() => pitch(type, cell)}>
        {p.name} · 타이밍 시작 <ChevronRight size={18} />
      </button>
    </div>
  )
}
function PitchMeter({
  control,
  actions,
}: {
  control: NonNullable<MatchScore['control']>
  actions: MatchActions
}) {
  const needle = useRef<HTMLElement>(null)
  const duration = useGameUI((state) => state.score!.release) - control.start
  const percent = (ms: number) => (ms / duration) * 100 + '%'
  useEffect(() => {
    if (control.grade) return
    let frame: number
    function move() {
      if (needle.current)
        needle.current.style.left = percent(Math.min(duration, actions.clock() - control.start))
      frame = requestAnimationFrame(move)
    }
    function key(e: KeyboardEvent) {
      if (e.code !== 'Space') return
      e.preventDefault()
      if (!e.repeat) actions.releasePitch()
    }
    move()
    window.addEventListener('keydown', key)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', key)
    }
  }, [control.grade, actions, duration])
  return (
    <button
      id="releasePitch"
      data-grade={control.grade}
      disabled={!!control.grade}
      onPointerDown={(e) => {
        if (e.button === 0) actions.releasePitch()
      }}
      onClick={(e) => {
        if (e.detail === 0) actions.releasePitch()
      }}
    >
      <span>{control.grade || '초록 구간에서 탭 · Space'}</span>
      <span className="meterTrack">
        {releaseWindows.map(({ grade, ms }) => (
          <i
            key={grade}
            data-grade={grade}
            style={{ left: percent(control.target - ms), width: percent(ms * 2) }}
          />
        ))}
        <b ref={needle} style={{ left: percent(control.stop ?? (control.grade ? duration : 0)) }} />
      </span>
    </button>
  )
}

export function MatchPanel({ s, actions }: { s: MatchScore; actions: MatchActions }) {
  const level = useGameUI((state) => state.options.level)
  const [confirm, setConfirm] = useState(false)
  const { stage, current } = useGameUI((state) => state.score!)
  if (
    !s.paused &&
    s.bullpen &&
    s.phase === 'live' &&
    current &&
    s.control &&
    (stage === 'result' || stage === 'analysis')
  ) {
    const { stop, target, grade } = s.control
    const delta = Math.round((stop ?? target) - target)
    return (
      <div className="bullpenResult" data-grade={grade} role="status">
        <b>{s.last}</b>
        <small>
          {current.type.name} · {current.kmh} km/h
          {stop === undefined ? ' · 미입력' : ' · ' + (delta > 0 ? '+' : '') + delta + ' ms'}
        </small>
      </div>
    )
  }
  if (!s.paused && s.phase === 'live')
    return s.bottom && s.control && (stage === 'windup' || stage === 'pitch') ? (
      <PitchMeter control={s.control} actions={actions} />
    ) : null
  if (!s.paused && s.phase === 'pitch') return <PitchCall s={s} pitch={actions.pitch} />
  if (s.bullpen)
    return (
      <div className="matchCurtain">
        <div className="matchCard" role="dialog" aria-label="투수 연습 일시정지">
          <div className="matchTag">
            <Crosshair size={16} /> 투수 연습
          </div>
          <h1>일시정지</h1>
          <p>
            {s.bullpen.completed}구 · 스트라이크 {s.bullpen.strikes} · 완벽 {s.bullpen.perfect}
          </p>
          <div className="matchActions">
            <button onClick={actions.exit}>메인으로</button>
            <button className="primary" id="matchNext" onClick={actions.proceed}>
              계속하기
            </button>
          </div>
        </div>
      </div>
    )
  const final = s.phase === 'final',
    intro = s.phase === 'intro'
  const heading = confirm
    ? '경기 종료'
    : s.paused
      ? '일시정지'
      : intro
        ? '9이닝 풀게임'
        : final
          ? s.runs[0] > s.runs[1]
            ? '승리'
            : '패배'
          : half(s) + ' · ' + (s.bottom ? '수비' : '공격')
  return (
    <div className="matchCurtain">
      <div className="matchCard" role="dialog" aria-label={heading}>
        <div className="matchTag">
          <Trophy size={16} /> NIGHT BAT　/　{levels[level].name}
        </div>
        <h1>{heading}</h1>
        {intro ? (
          <div className="rules">
            <p>
              <b>초 · 공격</b>원정팀으로 선공해요. PCI로 조준하고 스윙하세요.
            </p>
            <p>
              <b>말 · 수비</b>구종과 코스를 고른 뒤 초록 구간에서 탭하거나 Space를 누르세요. 수비와
              주루는 자동이에요.
            </p>
            <p>
              <b>9회 동점</b>승부가 날 때까지 연장전을 진행해요.
            </p>
          </div>
        ) : (
          <>
            <p>
              {confirm
                ? '경기를 종료하면 진행 중인 기록이 사라져요.'
                : s.paused
                  ? half(s) + ' · ' + s.outs + '아웃'
                  : s.notice}
            </p>
            {final && (
              <div className="finalScore">
                나　{s.runs[0]}　–　{s.runs[1]}　CPU
              </div>
            )}
            <Lines s={s} />
          </>
        )}
        <div className="matchActions">
          <button
            onClick={() =>
              confirm ? setConfirm(false) : final || intro ? actions.exit() : setConfirm(true)
            }
          >
            {confirm ? '취소' : final || intro ? '메인으로' : '경기 종료'}
          </button>
          <button
            className="primary"
            id="matchNext"
            onClick={confirm ? actions.exit : final ? actions.openMatch : actions.proceed}
          >
            {confirm
              ? '종료하기'
              : s.paused
                ? '계속하기'
                : intro
                  ? '경기 시작'
                  : final
                    ? '다시 경기'
                    : s.bottom
                      ? '투구 선택'
                      : '타석으로'}
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
    </div>
  )
}
