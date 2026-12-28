'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { pageScroller } from '@/lib/analytics';

export type HeatPoint = { x: number; y: number; layer: 'content' | 'fixed' };
type Message = { type: 'sbai-heat'; points: HeatPoint[]; show: boolean };

const DOT = 64;

function Dot({ left, top }: { left: number; top: number }) {
  return (
    <span
      style={{
        position: 'absolute',
        left: left - DOT / 2,
        top: top - DOT / 2,
        width: DOT,
        height: DOT,
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(239,68,68,0.75) 0%, rgba(249,115,22,0.45) 35%, rgba(250,204,21,0.18) 60%, rgba(250,204,21,0) 72%)',
        mixBlendMode: 'multiply',
        pointerEvents: 'none',
      }}
    />
  );
}

// Inside the admin heatmap preview only: draws tap positions over the real screen. The admin page
// loads a screen in a frame with ?heatmap=1 and sends the taps with postMessage.
export default function HeatmapOverlay() {
  const [active, setActive] = useState(false);
  const [data, setData] = useState<Message | null>(null);
  // The element the page scrolls in. Content dots are placed inside it, so the browser moves them
  // with the content while scrolling (no redraw per scroll frame, so nothing lags or drifts).
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (window.self === window.top) return;
    if (!new URLSearchParams(window.location.search).has('heatmap')) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActive(true);
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const msg = e.data as Message;
      if (msg?.type === 'sbai-heat') setData(msg);
    };
    // The scroll area can change once the screen has loaded; check now and then, not on every scroll
    const check = () => {
      const el = pageScroller();
      setScroller((cur) => (cur === el ? cur : el));
    };
    const onResize = () => setTick((n) => n + 1);
    check();
    window.addEventListener('message', onMessage);
    window.addEventListener('resize', onResize);
    window.parent.postMessage({ type: 'sbai-heat-ready' }, window.location.origin);
    const t = window.setInterval(check, 1000);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('resize', onResize);
      window.clearInterval(t);
    };
  }, []);

  // An inner scroll area needs to be a positioning parent for the dots placed inside it
  useEffect(() => {
    if (!scroller || isDocument(scroller)) return;
    if (getComputedStyle(scroller).position !== 'static') return;
    const { style } = scroller;
    const prev = style.getPropertyValue('position');
    style.setProperty('position', 'relative');
    return () => { style.setProperty('position', prev); };
  }, [scroller]);

  if (!active || !data || !data.show || !scroller) return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const doc = isDocument(scroller);
  const left = doc ? 0 : scroller.getBoundingClientRect().left;
  const height = doc ? document.documentElement.scrollHeight : scroller.scrollHeight;
  const content = data.points.filter((p) => p.layer === 'content');
  const fixed = data.points.filter((p) => p.layer === 'fixed');

  return (
    <>
      {createPortal(
        <div
          aria-hidden
          style={{ position: 'absolute', left: 0, top: 0, width: '100%', height, overflow: 'hidden', zIndex: 9998, pointerEvents: 'none' }}
        >
          {content.map((p, i) => <Dot key={i} left={p.x * vw - left} top={p.y} />)}
        </div>,
        doc ? document.body : scroller,
      )}
      {createPortal(
        <div aria-hidden style={{ position: 'fixed', inset: 0, zIndex: 9999, pointerEvents: 'none' }}>
          {fixed.map((p, i) => <Dot key={i} left={p.x * vw} top={p.y < 0 ? vh + p.y : p.y} />)}
        </div>,
        document.body,
      )}
    </>
  );
}

function isDocument(el: HTMLElement) {
  return el === document.scrollingElement || el === document.documentElement || el === document.body;
}
