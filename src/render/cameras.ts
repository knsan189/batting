// Batting views. Distances are in metres behind the plate; the lens gets longer with them, so the
// strike zone keeps its size. Close up, perspective holds every pitch above the zone until the last
// moment. From further back, high and low pitches separate earlier but the pitcher looks bigger.
// Focus uses the throwing shoulder for the offset, with room for the follow-through on phones.
export const focusCamera = {
  name: '타격 집중',
  hint: '높은 공과 낮은 공을 일찍 구분해요',
  landscape: 11,
  portrait: 10,
  portraitPitcherScale: 0.47,
  portraitHorizon: 0.36,
  side: 0.52,
  portraitSide: 0.27,
  zoom: 1.08,
  horizon: 0.4,
  ballPerspective: 8,
}
export const cameras = [
  { name: '기본', hint: '균형 잡힌 정면 시점', landscape: 6, portrait: 4, side: 0 },
  { name: '대각', hint: '공이 투수 몸과 덜 겹쳐요', landscape: 6, portrait: 4, side: 0.35 },
  { name: '가까이', hint: '넓은 시야, 막판에 빨라 보여요', landscape: 3, portrait: 3, side: 0 },
  { name: '망원', hint: '정면에서 투수를 크게 봐요', landscape: 9, portrait: 6, side: 0 },
  focusCamera,
]
