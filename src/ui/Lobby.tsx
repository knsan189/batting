import { ChevronsRight, Target, Gauge, CircleDot, MousePointer2, Hand } from 'lucide-react'
import artwork from '../assets/title.png'
import { levels, profiles } from '../game/practice'
import { average, useGameUI } from './store'
import { PracticeSettings } from './PracticeSettings'

export function Lobby({
  start,
  touch,
  openMatch,
  openBullpen,
}: {
  start: () => void
  touch: boolean
  openMatch: () => void
  openBullpen: () => void
}) {
  const options = useGameUI((state) => state.options)
  const score = useGameUI((state) => state.score)!
  const paused = score.paused
  return (
    <main className="lobby">
      <img src={artwork} alt="" className="key-art" draggable={false} />
      <div className="intro">
        <div className="wordmark" aria-label="Night Bat">
          <svg viewBox="0 0 350 156" aria-hidden="true">
            <g transform="translate(34 0) skewX(-13)" strokeWidth="3" strokeLinejoin="round">
              <text
                x="0"
                y="72"
                fill="white"
                stroke="white"
                textLength="310"
                lengthAdjust="spacingAndGlyphs"
              >
                NIGHT
              </text>
              <text
                x="0"
                y="149"
                fill="var(--lime)"
                stroke="var(--lime)"
                textLength="206"
                lengthAdjust="spacingAndGlyphs"
              >
                BAT
              </text>
              <path
                fill="var(--lime)"
                d="M215 148l28-63h19l-28 63zm26 0 28-63h19l-28 63zm26 0 28-63h19l-28 63z"
              />
            </g>
          </svg>
        </div>
      </div>
      <div className="launch">
        <div className="launch-title">
          <i />
          {paused ? '일시정지' : '플레이 모드'}
          <i />
        </div>
        {paused ? (
          <div className="summary">
            투구 {score.total}　 {score.atBats}타수 {score.hits}안타　 타율 {average(score)}
          </div>
        ) : (
          <div className="summary">
            <span>
              <CircleDot />
              {profiles[options.profile].name}
            </span>
            <span>
              <Gauge />
              {levels[options.level].name}
            </span>
            <span>
              <Target />
              구종 {options.picks.length}개
            </span>
          </div>
        )}
        <div className="launch-actions">
          <button id="start" onClick={start}>
            {paused ? '타격 계속' : '타격 연습'}
            <ChevronsRight strokeWidth={3} />
          </button>
          <PracticeSettings />
        </div>
        <div className="moreModes">
          <button id="bullpen" onClick={openBullpen}>
            <Target size={17} />
            투수 연습
          </button>
          <button id="fullGame" onClick={openMatch}>
            <span>9이닝 풀게임</span>
            <b>VS CPU</b>
            <ChevronsRight size={18} />
          </button>
        </div>
        <div className="instructions">
          {touch ? (
            <>
              <Hand size={15} />
              {options.leftSwing ? '오른손으로 조준 · 왼손으로 스윙' : '왼손으로 조준 · 오른손으로 스윙'}
            </>
          ) : (
            <>
              <MousePointer2 size={15} />
              마우스로 조준 · 클릭 노말 · Q 컨택 · E 파워
            </>
          )}
        </div>
      </div>
    </main>
  )
}
