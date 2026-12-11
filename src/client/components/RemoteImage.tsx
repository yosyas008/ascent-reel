import { useState, type CSSProperties } from 'react';

export function RemoteImage({
  src,
  alt,
  className,
  style,
  compact,
}: {
  src: string | null | undefined;
  alt: string;
  className?: string;
  style?: CSSProperties;
  compact?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span className={`img-fallback ${compact ? 'compact' : ''} ${className || ''}`} role="img" aria-label="Image failed to load">
        {compact ? '—' : 'Image failed to load'}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      style={style}
      referrerPolicy="no-referrer"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}
