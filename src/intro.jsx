import { random } from './random'

export function animateIntro(canvas) {
  const context = canvas.getContext('2d')
  if (!context) return
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const rng = random(6196)
  const particles = Array.from({ length: matchMedia('(max-width: 759px)').matches ? 96 : 144 }, () => ({
    x: rng(), y: rng(), phase: rng() * Math.PI * 2,
    speed: .023 + rng() * .05, size: .8 + rng() ** 3 * 2.8,
    alpha: .32 + rng() * .54, gold: rng() > .76, star: rng() > .90,
  }))
  let width = 0, height = 0, frame = 0, lastPaint = -Infinity
  const start = performance.now()

  function draw(time) {
    context.clearRect(0, 0, width, height)
    for (const particle of particles) {
      const drift = (Math.sin(particle.phase + time * .62) - Math.sin(particle.phase)) * 11
      const x = particle.x * width + drift
      const y = ((particle.y + time * particle.speed) % 1) * height
      context.globalAlpha = particle.alpha
      context.fillStyle = particle.gold ? '#f3c88f' : '#b8fff0'
      if (particle.star) {
        context.font = (4 + particle.size * 1.9) + 'px Georgia'
        context.fillText('✦', x, y)
      } else {
        context.beginPath()
        context.ellipse(x, y, particle.size, particle.size * .62, particle.phase + time * .55, 0, Math.PI * 2)
        context.fill()
      }
    }
    context.globalAlpha = 1
  }

  function size() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    const scale = Math.min(1.5, devicePixelRatio || 1)
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    context.setTransform(scale, 0, 0, scale, 0, 0)
    draw(reducedMotion.matches ? 0 : (performance.now() - start) / 1000)
  }

  function tick(now) {
    if (now - lastPaint >= 40) {
      lastPaint = now
      draw((now - start) / 1000)
    }
    frame = requestAnimationFrame(tick)
  }

  size()
  if (!reducedMotion.matches) frame = requestAnimationFrame(tick)
  window.addEventListener('resize', size)
  return () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('resize', size)
  }
}
