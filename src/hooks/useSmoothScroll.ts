import { useEffect, type RefObject } from 'react';

/**
 * Damped 60/120fps momentum wheel scrolling for desktop Electron views.
 * - Never hijacks nested scrollable elements unless they hit their edge.
 * - Syncs immediately on native scrollbar drags or tab switches.
 * - Automatically bypassed when `enabled` is false (perf mode / user toggle).
 */
export function useSmoothScroll(ref: RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;

    let current = el.scrollTop;
    let target = el.scrollTop;
    let lastWritten = el.scrollTop;
    let rafId = 0;
    let lastTs = 0;
    let isAnimating = false;

    const getMax = () => Math.max(0, el.scrollHeight - el.clientHeight);

    const step = (now: number) => {
      const dt = lastTs ? Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000)) : 1 / 60;
      lastTs = now;
      const diff = target - current;
      if (Math.abs(diff) < 0.35) {
        current = target;
        el.scrollTop = target;
        lastWritten = el.scrollTop;
        isAnimating = false;
        lastTs = 0;
        return;
      }
      const alpha = 1 - Math.exp(-11.5 * dt);
      current += diff * alpha;
      el.scrollTop = current;
      lastWritten = el.scrollTop;
      rafId = requestAnimationFrame(step);
    };

    const canInnerScroll = (node: HTMLElement | null, deltaY: number): boolean => {
      let cur: HTMLElement | null = node;
      while (cur && cur !== el) {
        const style = window.getComputedStyle(cur);
        const scrollable = /(auto|scroll)/.test(style.overflowY) && cur.scrollHeight > cur.clientHeight + 2;
        if (scrollable) {
          if (deltaY > 0 && cur.scrollTop + cur.clientHeight < cur.scrollHeight - 1) return true;
          if (deltaY < 0 && cur.scrollTop > 1) return true;
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (canInnerScroll(e.target as HTMLElement | null, e.deltaY)) return;
      const max = getMax();
      if (max <= 0) return;

      e.preventDefault();
      if (!isAnimating) {
        current = el.scrollTop;
        target = el.scrollTop;
      }
      const scale = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? el.clientHeight : 1;
      target = Math.max(0, Math.min(max, target + e.deltaY * scale * 1.35));

      if (!isAnimating) {
        isAnimating = true;
        lastTs = 0;
        rafId = requestAnimationFrame(step);
      }
    };

    const onNativeScroll = () => {
      if (Math.abs(el.scrollTop - lastWritten) <= 2) return;
      cancelAnimationFrame(rafId);
      isAnimating = false;
      lastTs = 0;
      current = el.scrollTop;
      target = el.scrollTop;
      lastWritten = el.scrollTop;
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('scroll', onNativeScroll, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('scroll', onNativeScroll);
    };
  }, [ref, enabled]);
}
