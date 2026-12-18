<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { OVERDUE_PALETTE, getPriorityPalette } from '../constants/priorities'
import type { TodoPriority } from '../types'

interface Bubble {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  phase: number
  life: number
  maxLife: number
}

const props = defineProps<{
  progress: number
  priority: TodoPriority
  isOverdue: boolean
  isArchived: boolean
  isExpanded: boolean
  isDragging: boolean
}>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const bubbles: Bubble[] = []
let slosh = 0
let lastDragX: number | null = null
let rafId: number | null = null
let resizeObserver: ResizeObserver | null = null
let resizeTimer: number | undefined
let cachedWidth = 0
let cachedHeight = 0
let cachedDpr = 1
let cachedCtx: CanvasRenderingContext2D | null = null

const reducedMotion = typeof window !== 'undefined'
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function syncCanvasSize(immediate = false): void {
  const canvas = canvasRef.value
  const parent = canvas?.parentElement
  if (!canvas || !parent) return

  const apply = () => {
    const w = parent.clientWidth
    const h = parent.clientHeight
    if (w <= 0 || h <= 0) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const targetW = Math.round(w * dpr)
    const targetH = Math.round(h * dpr)
    cachedWidth = w
    cachedHeight = h
    cachedDpr = dpr
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW
      canvas.height = targetH
      cachedCtx = canvas.getContext('2d')
    }
    draw(performance.now())
  }

  if (immediate) {
    if (resizeTimer) window.clearTimeout(resizeTimer)
    apply()
    return
  }

  if (resizeTimer) window.clearTimeout(resizeTimer)
  resizeTimer = window.setTimeout(apply, 90)
}

function spawnBubble(crestX: number, height: number, burst = false): void {
  if (bubbles.length > 26) return
  const r = burst ? 1.1 + Math.random() * 1.9 : 1.3 + Math.random() * 2.3
  bubbles.push({
    x: crestX - 6 + Math.random() * 14,
    y: 4 + Math.random() * Math.max(8, height - 8),
    vx: (burst ? 0.35 : 0.12) + Math.random() * 0.28,
    vy: -(0.18 + Math.random() * 0.36),
    r,
    phase: Math.random() * Math.PI * 2,
    life: 0,
    maxLife: (burst ? 38 : 55) + Math.random() * 45
  })
}

function notifyDrag(clientX: number): void {
  if (lastDragX !== null) {
    const dx = clientX - lastDragX
    slosh = Math.max(-14, Math.min(14, dx * 1.4))
    if (Math.abs(dx) > 1.5 && props.progress > 0 && props.progress < 100 && !reducedMotion && cachedWidth > 0) {
      const crestX = (cachedWidth * props.progress) / 100
      spawnBubble(crestX, cachedHeight, true)
      if (Math.random() < 0.6) spawnBubble(crestX, cachedHeight, true)
    }
  }
  lastDragX = clientX
}

function resetDrag(): void {
  lastDragX = null
}

defineExpose({ notifyDrag, resetDrag })

function draw(time: number): void {
  const canvas = canvasRef.value
  if (!canvas || cachedWidth <= 0 || cachedHeight <= 0) return

  const ctx = cachedCtx ?? canvas.getContext('2d')
  if (!ctx) return
  cachedCtx = ctx

  ctx.save()
  ctx.scale(cachedDpr, cachedDpr)
  const w = cachedWidth
  const h = cachedHeight
  ctx.clearRect(0, 0, w, h)

  // Archived collapsed capsules keep their own clean card surface without soda fill
  if (props.isArchived && !props.isExpanded) {
    bubbles.length = 0
    ctx.restore()
    return
  }

  const pal = getPriorityPalette(props.priority)
  const useOverduePalette = props.isOverdue && !props.isExpanded
  const fillCol = useOverduePalette ? OVERDUE_PALETTE.fill : pal.fill
  const fillBackCol = useOverduePalette ? OVERDUE_PALETTE.fillBack : pal.fillBack
  const waveCol = useOverduePalette ? OVERDUE_PALETTE.wave : pal.wave
  const bubbleCol = useOverduePalette ? OVERDUE_PALETTE.bubble : pal.bubble

  const pct = props.progress
  if (pct > 0) {
    const baseX = (w * pct) / 100
    if (pct >= 100) {
      ctx.fillStyle = fillCol
      ctx.fillRect(0, 0, w, h)
      bubbles.length = 0
    } else {
      const t = reducedMotion ? 0 : time * 0.0024
      slosh *= 0.91
      const amp1 = reducedMotion ? 1.5 : 2.6 + Math.min(4.5, Math.abs(slosh) * 0.45)
      const amp2 = reducedMotion ? 1.0 : 1.8 + Math.min(3.0, Math.abs(slosh) * 0.3)

      // Back wave
      ctx.beginPath()
      ctx.moveTo(0, 0)
      for (let y = 0; y <= h; y += 2) {
        const x = baseX + Math.sin(y * 0.21 - t * 0.85 + 1.4) * amp2 + Math.cos(y * 0.11 + t * 0.5) * 1.1
        ctx.lineTo(x, y)
      }
      ctx.lineTo(0, h)
      ctx.closePath()
      ctx.fillStyle = fillBackCol
      ctx.fill()

      // Front wave
      ctx.beginPath()
      ctx.moveTo(0, 0)
      const crestPts: Array<{ x: number; y: number }> = []
      for (let y = 0; y <= h; y += 2) {
        const x = baseX + Math.sin(y * 0.25 + t * 1.25) * amp1 + Math.sin(y * 0.13 - t * 0.7) * 1.2
        crestPts.push({ x, y })
        ctx.lineTo(x, y)
      }
      ctx.lineTo(0, h)
      ctx.closePath()
      ctx.fillStyle = fillCol
      ctx.fill()

      // Wave crest stroke + specular highlight
      ctx.beginPath()
      crestPts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)))
      ctx.strokeStyle = waveCol
      ctx.lineWidth = 1.4
      ctx.stroke()

      ctx.beginPath()
      crestPts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x - 1, pt.y) : ctx.lineTo(pt.x - 1, pt.y)))
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)'
      ctx.lineWidth = 0.8
      ctx.stroke()

      if (!reducedMotion) {
        if (Math.random() < 0.24) spawnBubble(baseX, h, false)
        for (let i = bubbles.length - 1; i >= 0; i--) {
          const b = bubbles[i]
          b.life += 1
          b.x += b.vx + Math.sin(b.life * 0.14 + b.phase) * 0.22
          b.y += b.vy
          if (b.life >= b.maxLife || b.y < -4 || b.x > w + 4) {
            bubbles.splice(i, 1)
            continue
          }
          const pr = b.life / b.maxLife
          const alpha = pr < 0.2 ? pr / 0.2 : 1 - (pr - 0.2) / 0.8
          ctx.save()
          ctx.globalAlpha = Math.max(0, alpha * 0.92)
          ctx.beginPath()
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2)
          ctx.fillStyle = bubbleCol
          ctx.fill()
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)'
          ctx.lineWidth = 0.6
          ctx.stroke()
          ctx.beginPath()
          ctx.arc(b.x - b.r * 0.32, b.y - b.r * 0.32, Math.max(0.55, b.r * 0.28), 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(255, 255, 255, 0.92)'
          ctx.fill()
          ctx.restore()
        }
      }
    }
  } else {
    bubbles.length = 0
  }

  // Subtle 25% / 50% / 75% magnetic stop ticks while dragging
  if (props.isDragging) {
    ctx.save()
    for (const stop of [0.25, 0.5, 0.75]) {
      const tx = w * stop
      ctx.beginPath()
      ctx.arc(tx, h / 2, 1.8, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(36, 59, 58, 0.22)'
      ctx.fill()
    }
    ctx.restore()
  }

  ctx.restore()
}

function startLoop(): void {
  if (rafId !== null) return
  const step = (time: number) => {
    draw(time)
    const shouldKeepRunning =
      !reducedMotion &&
      !(props.isArchived && !props.isExpanded) &&
      ((props.progress > 0 && props.progress < 100) || props.isDragging)
    if (shouldKeepRunning) {
      rafId = window.requestAnimationFrame(step)
    } else {
      rafId = null
    }
  }
  rafId = window.requestAnimationFrame(step)
}

watch(
  () => [props.progress, props.priority, props.isOverdue, props.isArchived, props.isExpanded, props.isDragging],
  () => {
    draw(performance.now())
    startLoop()
  }
)

onMounted(() => {
  syncCanvasSize(true)
  const parent = canvasRef.value?.parentElement
  if (parent && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      syncCanvasSize(false)
    })
    resizeObserver.observe(parent)
  }
  startLoop()
})

onBeforeUnmount(() => {
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId)
    rafId = null
  }
  if (resizeTimer) {
    window.clearTimeout(resizeTimer)
  }
  resizeObserver?.disconnect()
  resizeObserver = null
})
</script>

<template>
  <canvas ref="canvasRef" class="soda-canvas" aria-hidden="true" />
</template>

<style scoped>
.soda-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
</style>
