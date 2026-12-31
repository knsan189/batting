import { useState } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { SlidersHorizontal, X } from 'lucide-react'
import { defaults, hands, levels, profiles, sides, types } from '../game/practice'
import { cameras } from '../render/cameras'
import { useGameUI } from './store'

const row = 'flex items-center justify-between gap-3'
function Choices({
  id,
  labels,
  selected,
  change,
}: {
  id: string
  labels: string[]
  selected: number[]
  change: (v: number[]) => void
}) {
  function toggle(i: number) {
    if (selected.length === labels.length) return change([i])
    if (selected.includes(i)) {
      if (selected.length > 1) change(selected.filter((v) => v !== i))
    } else change([...selected, i].sort((a, b) => a - b))
  }
  return (
    <div
      id={id}
      className={id === 'zones' ? 'grid grid-cols-3 gap-1 w-[46%]' : 'grid grid-cols-4 gap-1.5'}
    >
      {labels.map((label, i) => (
        <button key={label} type="button" aria-pressed={selected.includes(i)} onClick={() => toggle(i)}>
          {label}
        </button>
      ))}
    </div>
  )
}

export function PracticeSettings() {
  const options = useGameUI((s) => s.options)
  const save = useGameUI((s) => s.save)
  const history = useGameUI((s) => s.score!.history)
  const [draft, set] = useState(options)
  const [open, show] = useState(false)
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(v) => {
        if (v) set(options)
        show(v)
      }}
    >
      <Dialog.Trigger id="setup" className="inline-flex items-center gap-2">
        <SlidersHorizontal size={19} />
        연습 설정
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-20 bg-[#030d1edb]" />
        <Dialog.Popup
          id="settings"
          className="fixed top-1/2 left-1/2 z-30 -translate-x-1/2 -translate-y-1/2 outline-none"
        >
          <div className={row}>
            <Dialog.Title id="settingsTitle">타격 연습 설정</Dialog.Title>
            <Dialog.Close id="cancelOptions" aria-label="닫기">
              <X size={22} />
            </Dialog.Close>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
            <label>
              타석
              <select
                id="bats"
                value={draft.bats}
                onChange={(e) => set({ ...draft, bats: +e.target.value })}
              >
                {sides.map((name, i) => (
                  <option key={name} value={i}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              난이도
              <select
                id="level"
                value={draft.level}
                onChange={(e) => set({ ...draft, level: +e.target.value })}
              >
                {levels.map(({ name }, i) => (
                  <option key={name} value={i}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              투수 유형
              <select
                id="profile"
                value={draft.profile}
                onChange={(e) => {
                  const profile = +e.target.value
                  set({ ...draft, profile, picks: profiles[profile].mix })
                }}
              >
                {profiles.map((p, i) => (
                  <option key={p.name} value={i}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              던지는 손
              <select
                id="hand"
                value={draft.hand}
                onChange={(e) => set({ ...draft, hand: +e.target.value })}
              >
                {hands.map((name, i) => (
                  <option key={name} value={i}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="col-span-2 sm:col-span-4">
              타격 카메라
              <select
                id="camera"
                value={draft.camera}
                onChange={(e) => set({ ...draft, camera: +e.target.value })}
              >
                {cameras.map(({ name, hint }, i) => (
                  <option key={name} value={i}>
                    {name} · {hint}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <small id="levelHint">{levels[draft.level].hint}</small>
          <div className={row}>
            구종 선택 <b className="pick-count">{draft.picks.length}/8</b>
            <button id="allTypes" onClick={() => set({ ...draft, picks: defaults.picks })}>
              전체 선택
            </button>
          </div>
          <Choices
            id="picks"
            labels={types.map((p) => p.name)}
            selected={draft.picks}
            change={(picks) => set({ ...draft, picks })}
          />
          <div className={row}>
            투구 코스 <b className="pick-count">{draft.zones.length}/9</b>
            <button id="allZones" onClick={() => set({ ...draft, zones: defaults.zones })}>
              전체 선택
            </button>
          </div>
          <div className={row}>
            <Choices
              id="zones"
              labels={['↖', '↑', '↗', '←', '중앙', '→', '↙', '↓', '↘']}
              selected={draft.zones}
              change={(zones) => set({ ...draft, zones })}
            />
            <label>
              볼 비율 <b id="pct">{draft.balls}%</b>
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                id="ratio"
                value={draft.balls}
                onInput={(e) => set({ ...draft, balls: e.currentTarget.valueAsNumber })}
              />
              <small>카운트에 따라 볼 배합이 달라져요. 0%는 스트라이크만, 100%는 유인구만 나와요.</small>
            </label>
          </div>
          <details>
            <summary>최근 타석 기록</summary>
            <div id="history">{history.join('\n') || '아직 끝난 타석이 없어요.'}</div>
          </details>
          <div className={row + ' actions'}>
            <button id="resetOptions" onClick={() => set(defaults)}>
              기본값
            </button>
            <button
              id="saveOptions"
              onClick={() => {
                save(draft)
                show(false)
              }}
            >
              설정 적용
            </button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
