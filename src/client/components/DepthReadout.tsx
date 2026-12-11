import { useEffect, useRef, useState } from 'react';

export function DepthReadout({ meters, testId }: { meters: number; testId?: string }) {
  const [shown, setShown] = useState(meters);
  const [delta, setDelta] = useState(0);
  const from = useRef(meters);

  useEffect(() => {
    const start = from.current;
    const end = meters;
    if (start === end) return undefined;
    const gain = end - start;
    if (gain > 0) setDelta(gain);
    const hide = window.setTimeout(() => setDelta(0), 1100);
    const began = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - began) / 720);
      const eased = 1 - (1 - progress) ** 3;
      setShown(Math.round(start + (end - start) * eased));
      if (progress < 1) frame = requestAnimationFrame(step);
      else from.current = end;
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(hide);
    };
  }, [meters]);

  return (
    <strong className={`ds-depth-num ${delta ? 'slam' : ''}`} data-testid={testId}>
      {shown.toLocaleString()}m
      {delta > 0 && <em className="ds-delta">+{delta.toLocaleString()}m</em>}
    </strong>
  );
}

export function DiveBubbles({ fast }: { fast?: boolean }) {
  return (
    <div className={fast ? 'ds-bubbles fast' : 'ds-bubbles'} aria-hidden="true">
      {Array.from({ length: 14 }, (_, index) => (
        <i
          key={index}
          style={{
            left: `${(index * 13 + 4) % 96}%`,
            animationDelay: `${(index % 7) * 0.55}s`,
            animationDuration: `${5.5 + (index % 5) * 0.8}s`,
            width: index % 3 === 0 ? 8 : 4,
            height: index % 3 === 0 ? 8 : 4,
          }}
        />
      ))}
    </div>
  );
}
