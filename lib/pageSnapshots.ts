"use client"

/*
 * Copies of screens as they were when left (PageTransition saves one each
 * time a screen goes away), so the edge swipe can show the screen it goes
 * back to underneath the page, as iOS does. Plain DOM copies: styles and
 * colours still apply (theme included), nothing in them runs.
 */

export type PageSnapshot = { node: HTMLElement; scrollY: number }

const MAX = 6
const shots = new Map<string, PageSnapshot>()

export function savePageSnapshot(path: string, el: HTMLElement) {
  const node = el.cloneNode(true) as HTMLElement
  // A copy taken mid-transition carries React's view-transition names; they must stay unique.
  for (const n of [node, ...node.querySelectorAll<HTMLElement>("[style*='view-transition-name']")])
    n.style.viewTransitionName = ""
  shots.delete(path)
  shots.set(path, { node, scrollY: window.scrollY })
  if (shots.size > MAX) shots.delete(shots.keys().next().value!)
}

export function pageSnapshot(path: string | undefined): PageSnapshot | undefined {
  return path ? shots.get(path) : undefined
}
