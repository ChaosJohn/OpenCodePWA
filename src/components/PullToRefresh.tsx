import { useEffect, useRef, useState, type ReactNode, type CSSProperties, type RefObject } from "react"
import { IconRefresh } from "@/components/tui/icons"

const THRESHOLD = 64
const MAX_PULL = 120
const RESISTANCE = 0.4

export function PullToRefresh({
  onRefresh,
  children,
  className,
  style,
  containerRef: externalRef,
}: {
  onRefresh: () => Promise<void>
  children: ReactNode
  className?: string
  style?: CSSProperties
  containerRef?: RefObject<HTMLDivElement | null>
}) {
  const internalRef = useRef<HTMLDivElement>(null)
  const containerRef = externalRef ?? internalRef
  const [pullDistance, setPullDistance] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [pulling, setPulling] = useState(false)

  const pullingRef = useRef(false)
  const startYRef = useRef(0)
  const pullDistanceRef = useRef(0)
  const refreshingRef = useRef(false)
  const onRefreshRef = useRef(onRefresh)
  onRefreshRef.current = onRefresh

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    function onTouchStart(e: TouchEvent) {
      const el = containerRef.current
      if (!el) return
      if (el.scrollTop <= 0 && !refreshingRef.current) {
        startYRef.current = e.touches[0].clientY
        pullingRef.current = true
        setPulling(true)
      }
    }

    function onTouchMove(e: TouchEvent) {
      const el = containerRef.current
      if (!el) return
      if (!pullingRef.current) return
      const deltaY = e.touches[0].clientY - startYRef.current
      if (deltaY <= 0) {
        if (pullDistanceRef.current !== 0) {
          pullDistanceRef.current = 0
          setPullDistance(0)
        }
        return
      }
      if (el.scrollTop <= 0) {
        const resisted = Math.min(deltaY * RESISTANCE, MAX_PULL)
        pullDistanceRef.current = resisted
        setPullDistance(resisted)
        e.preventDefault()
      } else {
        pullingRef.current = false
        setPulling(false)
        pullDistanceRef.current = 0
        setPullDistance(0)
      }
    }

    function onTouchEnd() {
      if (!pullingRef.current) return
      pullingRef.current = false
      setPulling(false)
      if (pullDistanceRef.current >= THRESHOLD) {
        refreshingRef.current = true
        setRefreshing(true)
        setPullDistance(THRESHOLD)
        pullDistanceRef.current = THRESHOLD
        void onRefreshRef.current().finally(() => {
          refreshingRef.current = false
          setRefreshing(false)
          setPullDistance(0)
          pullDistanceRef.current = 0
        })
      } else {
        setPullDistance(0)
        pullDistanceRef.current = 0
      }
    }

    container.addEventListener("touchstart", onTouchStart, { passive: true })
    container.addEventListener("touchmove", onTouchMove, { passive: false })
    container.addEventListener("touchend", onTouchEnd, { passive: true })
    container.addEventListener("touchcancel", onTouchEnd, { passive: true })

    return () => {
      container.removeEventListener("touchstart", onTouchStart)
      container.removeEventListener("touchmove", onTouchMove)
      container.removeEventListener("touchend", onTouchEnd)
      container.removeEventListener("touchcancel", onTouchEnd)
    }
  }, [])

  const progress = Math.min(pullDistance / THRESHOLD, 1)
  const showIndicator = refreshing || pullDistance > 0

  return (
    <div
      ref={containerRef}
      className={className ?? "oc-content"}
      style={{ ...style, overscrollBehavior: "contain" }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: `${pullDistance}px`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          pointerEvents: "none",
          color: "var(--oc-text-muted)",
          zIndex: 0,
        }}
      >
        {showIndicator ? (
          <IconRefresh
            className={refreshing ? "oc-icon-spin" : ""}
            style={{
              transform: refreshing ? undefined : `rotate(${progress * 180}deg)`,
              transition: pulling ? "none" : "transform 0.2s ease",
              opacity: refreshing ? 1 : Math.max(progress, 0.3),
            }}
          />
        ) : null}
      </div>
      <div
        style={{
          transform: `translateY(${pullDistance}px)`,
          transition: pulling ? "none" : "transform 0.3s ease",
          position: "relative",
        }}
      >
        {children}
      </div>
    </div>
  )
}
