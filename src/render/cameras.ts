// Batting views. Distances are in metres behind the plate; the lens gets longer with them, so the
// strike zone keeps its size. Close up, perspective holds every pitch above the zone until the last
// moment. From further back, high and low pitches separate earlier but the pitcher looks bigger.
// Portrait screens are narrow, so they stay closer to keep him from filling the view.
// `side` moves the camera away from the batter, which keeps the ball clear of the pitcher's body.
export const cameras = [
  { name: '기본', hint: '균형 잡힌 정면 시점', landscape: 6, portrait: 4, side: 0 },
  { name: '대각', hint: '공이 투수 몸과 덜 겹쳐요', landscape: 6, portrait: 4, side: 0.35 },
  { name: '가까이', hint: '넓은 시야, 막판에 빨라 보여요', landscape: 3, portrait: 3, side: 0 },
  { name: '망원', hint: '높낮이가 가장 일찍 보여요', landscape: 9, portrait: 6, side: 0 },
]
