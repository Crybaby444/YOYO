'use client';

import { useCallback, useState } from 'react';

/**
 * A cover in Near you: the listing's photo, or the catalog's own quiet "No photo" sheet — when there is none, and
 * when it cannot be loaded (also when it failed in the server's HTML, before React was there to hear the error),
 * so a broken picture is never shown (as `ListingCard` does).
 */
export function NearCover({
  src,
  size,
  noPhoto,
}: {
  src: string | null | undefined;
  size: 'feature' | 'row';
  noPhoto: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const ref = useCallback(
    (img: HTMLImageElement | null) => {
      if (img && src && img.complete && img.naturalWidth === 0) setFailed(src);
    },
    [src],
  );
  if (src && src !== failed)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- sized by the API's storage (card 640×480, thumb)
      <img
        ref={ref}
        src={src}
        onError={() => setFailed(src)}
        alt=""
        width={size === 'feature' ? 640 : 160}
        height={size === 'feature' ? 480 : 160}
        loading="lazy"
        decoding="async"
        className="ease-yoyo size-full object-cover transition-transform duration-450 group-hover/near:scale-[1.03] motion-reduce:transition-none"
      />
    );
  return (
    <span
      data-no-photo=""
      className="text-ink/70 grid size-full place-items-center px-2 text-center text-xs font-bold"
    >
      {size === 'feature' ? noPhoto : <span className="sr-only">{noPhoto}</span>}
    </span>
  );
}
