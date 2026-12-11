import React, { useState, useEffect, useRef } from 'react';
import {
  findCuratedMedia,
  resolveDestinationMedia,
  buildResponsiveUnsplashSrcSet,
  optimizeUnsplashUrl,
  MEDIA_API_STATUS,
} from '../services/mediaService';
import { ImageOff } from 'lucide-react';

const DestinationImage = ({
  name = '',
  country = '',
  climate = '',
  src = '',
  alt,
  className = 'w-full h-full object-cover',
  sizes = '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw',
  priority = false,
  showCaption = false,
  onMediaResolved,
}) => {
  const initial = findCuratedMedia(name, climate, src);
  const [media, setMedia] = useState(initial);
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);
  const imgRef = useRef(null);

  useEffect(() => {
    let active = true;
    const curated = findCuratedMedia(name, climate, src);
    setMedia(curated);
    setErrored(false);
    setLoaded(false);

    if (MEDIA_API_STATUS.googlePlacesConfigured || MEDIA_API_STATUS.unsplashConfigured) {
      resolveDestinationMedia({ name, country, climate, fallbackUrl: src }).then((resolved) => {
        if (active && resolved) {
          setMedia(resolved);
          onMediaResolved?.(resolved);
        }
      });
    } else {
      onMediaResolved?.(curated);
    }

    return () => {
      active = false;
    };
  }, [name, country, climate, src]);

  // Immediately clear shimmer if browser served image synchronously from cache
  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [media.url]);

  const handleError = () => {
    const fallback = findCuratedMedia(name, climate, '');
    if (media.url !== fallback.url) {
      setMedia(fallback);
    } else {
      setErrored(true);
      setLoaded(true);
    }
  };

  if (errored) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-[#EFEAE0] dark:bg-[#1D2421] text-[#142D27] dark:text-[#CBB89E] p-4 text-center ${className}`}
        role="img"
        aria-label={alt || media.label}
      >
        <ImageOff className="w-6 h-6 opacity-60 mb-1.5" />
        <span className="text-[11px] font-medium tracking-wide opacity-80">
          {name || media.label}
        </span>
      </div>
    );
  }

  const resolvedSrc = optimizeUnsplashUrl(media.url, priority ? 1000 : 640, 75);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#EFEAE0] dark:bg-[#1D2421]">
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-gradient-to-r from-[#E8E1D3] via-[#F6F3EB] to-[#E8E1D3] dark:from-[#1D2421] dark:via-[#26312C] dark:to-[#1D2421]"
        />
      )}
      <img
        ref={imgRef}
        src={resolvedSrc}
        srcSet={buildResponsiveUnsplashSrcSet(media.url)}
        sizes={sizes}
        alt={alt || media.label}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        onLoad={() => setLoaded(true)}
        onError={handleError}
        className={`${className} transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
      />
      {showCaption && <span className="sr-only">{media.label}</span>}
    </div>
  );
};

export default DestinationImage;
