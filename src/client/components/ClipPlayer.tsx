import { useEffect, useRef, useState, type RefObject } from 'react';

export function ClipPlayer({
  src,
  kind,
  clipSeconds,
  sessionKey,
}: {
  src: string;
  kind: 'audio' | 'video';
  clipSeconds: number;
  sessionKey: string;
}) {
  const media = useRef<HTMLMediaElement>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    return () => {
      const node = media.current;
      if (!node) return;
      node.pause();
      node.removeAttribute('src');
      node.load();
    };
  }, []);

  useEffect(() => {
    const node = media.current;
    if (!node) return undefined;
    const onTime = () => {
      if (clipSeconds && node.currentTime >= clipSeconds) {
        node.pause();
        node.currentTime = clipSeconds;
        setPlaying(false);
      }
      setTime(Math.min(node.currentTime, clipSeconds || node.currentTime));
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    node.addEventListener('timeupdate', onTime);
    node.addEventListener('seeked', onTime);
    node.addEventListener('play', onPlay);
    node.addEventListener('pause', onPause);
    return () => {
      node.removeEventListener('timeupdate', onTime);
      node.removeEventListener('seeked', onTime);
      node.removeEventListener('play', onPlay);
      node.removeEventListener('pause', onPause);
    };
  }, [clipSeconds, sessionKey, kind]);

  function toggle() {
    const node = media.current;
    if (!node) return;
    if (clipSeconds && node.currentTime >= clipSeconds - 0.05) node.currentTime = 0;
    if (node.paused) void node.play();
    else node.pause();
  }

  const pct = clipSeconds ? Math.min(100, (time / clipSeconds) * 100) : 0;
  return (
    <div className="clip-player" data-testid="classic-audio">
      {kind === 'video' ? (
        <video key={sessionKey} ref={media as RefObject<HTMLVideoElement>} src={src} playsInline preload="metadata" />
      ) : (
        <audio key={sessionKey} ref={media as RefObject<HTMLAudioElement>} src={src} preload="metadata" />
      )}
      {playing && (
        <div className="eq" aria-hidden="true">
          <i /><i /><i /><i /><i />
        </div>
      )}
      <div className="clip-controls">
        <button type="button" className="clip-play" onClick={toggle}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <div className="clip-bar" aria-hidden="true">
          <span style={{ width: `${pct}%` }} />
        </div>
        <span className="clip-time">
          {time.toFixed(1)}s / {clipSeconds}s
        </span>
      </div>
    </div>
  );
}
