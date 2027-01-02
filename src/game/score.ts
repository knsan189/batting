type Phase = 'intro' | 'live' | 'pitch' | 'change' | 'final'
export function newScore() {
  return {
    inning: 1,
    bottom: false,
    outs: 0,
    bases: 0,
    runs: [0, 0],
    hits: [0, 0],
    order: [1, 1],
    lines: [[0] as number[], [] as number[]],
    phase: 'intro' as Phase,
    paused: false,
    notice: '',
    last: '',
    count: { balls: 0, strikes: 0 },
    pitchCount: 0,
    bullpen: undefined as
      { cell: number; perfect: number; strikes: number; completed: number } | undefined,
    lastType: -1,
    control: undefined as
      { start: number; target: number; x: number; y: number; grade: string; stop?: number } | undefined,
    startingBases: 0,
    startingOuts: 0,
    scored: 0,
  }
}
export type MatchScore = ReturnType<typeof newScore>
type Outcome = { result: string; bases: number; carry: number; speed: number }

// Bits 0..2 hold first through third. A walk moves only the contiguous
// chain starting at first. A hit advances every runner by the hit distance.
export function scorePlay(score: MatchScore, play: Outcome) {
  const team = score.bottom ? 1 : 0
  const { result, bases, carry, speed } = play
  let runners = score.bases,
    outs = score.outs,
    runs = 0,
    label = result
  if (result === '볼넷') {
    if (runners === 7) runs++
    runners = (runners | (runners + 1)) & 7
  } else if (bases > 0) {
    score.hits[team]++
    const moved = ((runners << 1) | 1) << (bases - 1)
    runners = moved & 7
    for (let n = moved >> 3; n; n >>= 1) runs += n & 1
  } else {
    if (result.includes('땅볼') && runners & 1 && outs < 2 && speed >= 27) {
      outs++
      runners &= 6
      label = '병살타'
    } else if (result.includes('뜬공') && runners & 4 && outs < 2 && carry >= 78) {
      runners &= 3
      runs++
      label = '희생플라이'
    }
    outs++
  }
  if (score.bottom && score.inning >= 9 && bases !== 4)
    runs = Math.min(runs, Math.max(0, score.runs[0] - score.runs[1] + 1))
  score.runs[team] += runs
  score.scored = runs
  score.lines[team][score.inning - 1] += runs
  score.order[team] = (score.order[team] % 9) + 1
  score.bases = runners
  score.outs = outs
  score.notice = label + (runs ? '  +' + runs + '점' : '')
  score.count = { balls: 0, strikes: 0 }
  return label
}

export function finishHalf(s: MatchScore) {
  const [away, home] = s.runs
  const walkOff = s.bottom && home > away
  const complete = s.outs === 3 && (s.bottom ? home !== away : home > away)
  if (s.inning >= 9 && (walkOff || complete)) {
    s.phase = 'final'
  } else if (s.outs === 3) {
    if (s.bottom) s.inning++
    s.bottom = !s.bottom
    s.lines[s.bottom ? 1 : 0].push(0)
    s.bases = s.outs = 0
    s.phase = 'change'
    s.last = ''
    s.lastType = -1
  }
}
