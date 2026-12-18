export function captureFlipPositions(container: HTMLElement | null): Map<HTMLElement, number> {
  const positions = new Map<HTMLElement, number>()
  if (!container) return positions
  const items = container.querySelectorAll<HTMLElement>('.flip-item')
  items.forEach((el) => {
    positions.set(el, el.getBoundingClientRect().top)
  })
  return positions
}

export function playFlipAnimation(
  container: HTMLElement | null,
  firstTops: Map<HTMLElement, number>,
  movedId: string | null = null
): void {
  if (!container || firstTops.size === 0) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  const afterItems = container.querySelectorAll<HTMLElement>('.flip-item')
  const animating: HTMLElement[] = []

  afterItems.forEach((el) => {
    const first = firstTops.get(el)
    if (first === undefined) return
    const last = el.getBoundingClientRect().top
    const deltaY = first - last
    if (Math.abs(deltaY) > 0.5) {
      el.classList.add('flip-animating')
      el.style.transition = 'none'
      el.style.transform = `translateY(${deltaY}px)`
      if (movedId && el.dataset.taskId === movedId) {
        el.classList.add('flip-gliding')
      }
      animating.push(el)
    }
  })

  if (animating.length === 0) return
  void document.body.offsetHeight

  window.requestAnimationFrame(() => {
    animating.forEach((el) => {
      el.style.transition = 'transform 0.5s cubic-bezier(0.22, 1, 0.36, 1)'
      el.style.transform = 'translateY(0)'
      const cleanup = () => {
        el.style.transition = ''
        el.style.transform = ''
        el.classList.remove('flip-gliding', 'flip-animating')
      }
      el.addEventListener('transitionend', cleanup, { once: true })
    })
  })
}
