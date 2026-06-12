import React, { useState, useRef, useEffect } from 'react';
import { Play, Film, Maximize2 } from 'lucide-react';

interface VideoMessagePayload {
  url: string;
  thumbnail?: string;
  duration?: string;
  caption?: string;
  onPreview?: () => void;
  gifPlayback?: boolean;
}

export default function VideoMessage({ payload }: { payload: VideoMessagePayload }) {
  const { url, thumbnail, duration, caption, onPreview } = payload;
  const [isPlaying, setIsPlaying] = useState(false);
  const [imgError, setImgError] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (isPlaying && videoRef.current) {
      const playPromise = videoRef.current.play();
      if (playPromise !== undefined) {
        playPromise.catch((error) => {
          console.warn("Playback prevented or interrupted:", error);
        });
      }
    }
  }, [isPlaying]);

  // Filtrar legenda se for apenas o rótulo de tipo de mídia padrão (como [Vídeo] ou [Video])
  const isDefaultLabel = caption && /^\[(Imagem|Image|Vídeo|Video|VÃ­deo|VÃ­deo|Áudio|Audio|Ã udio|Documento|Arquivo)\]$/i.test(caption.trim());
  const cleanCaption = isDefaultLabel ? '' : caption;

  // Verificar se o thumbnail é válido e não nulo/indefinido como string
  const hasValidThumbnail = thumbnail && 
    thumbnail !== 'undefined' && 
    thumbnail !== 'null' && 
    thumbnail.trim() !== '';

  const isGif = payload.gifPlayback;

  if (isGif) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxWidth: '300px', width: '100%' }}>
        <div 
          style={{ 
            position: 'relative', 
            borderRadius: '12px', 
            overflow: 'hidden', 
            backgroundColor: '#0f172a',
            aspectRatio: '16/9',
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
            border: '1px solid rgba(255, 255, 255, 0.08)'
          }}
        >
          <video 
            src={url} 
            autoPlay 
            loop 
            muted 
            playsInline 
            style={{ width: '100%', height: '100%', display: 'block', objectFit: 'contain' }}
          />
        </div>
        {cleanCaption && (
          <span style={{ fontSize: '14px', marginTop: '2px', whiteSpace: 'pre-wrap', color: 'inherit' }}>
            {cleanCaption}
          </span>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxWidth: '300px', width: '100%' }}>
      <div 
        style={{ 
          position: 'relative', 
          borderRadius: '12px', 
          overflow: 'hidden', 
          backgroundColor: '#0f172a', 
          cursor: isPlaying ? 'default' : 'pointer',
          aspectRatio: '16/9',
          boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
          border: '1px solid rgba(255, 255, 255, 0.08)'
        }}
        onClick={() => !isPlaying && setIsPlaying(true)}
      >
        {!isPlaying ? (
          <>
            {hasValidThumbnail && !imgError ? (
              <img 
                src={thumbnail} 
                alt="Video Thumbnail" 
                onError={() => setImgError(true)}
                style={{ 
                  width: '100%', 
                  height: '100%', 
                  display: 'block', 
                  opacity: 0.8,
                  objectFit: 'cover' 
                }} 
              />
            ) : (
              <video 
                src={url} 
                preload="metadata" 
                style={{ 
                  width: '100%', 
                  height: '100%', 
                  display: 'block', 
                  opacity: 0.6, 
                  objectFit: 'cover', 
                  pointerEvents: 'none' 
                }} 
              />
            )}
            {/* Play Button Overlay */}
            <div style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              backgroundColor: 'rgba(15, 23, 42, 0.75)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: '50%',
              width: '52px',
              height: '52px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.3)',
              transition: 'all 0.2s ease-in-out',
              backdropFilter: 'blur(4px)'
            }}>
              <Play className="h-5 w-5 text-white fill-white ml-0.5" />
            </div>

            {/* Ícone de filme decorativo */}
            <div style={{
              position: 'absolute',
              top: '10px',
              left: '10px',
              backgroundColor: 'rgba(15, 23, 42, 0.6)',
              borderRadius: '6px',
              padding: '4px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              backdropFilter: 'blur(4px)'
            }}>
              <Film className="h-3.5 w-3.5" />
            </div>

            {/* Botão de Maximizar/Expandir */}
            {onPreview && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  onPreview();
                }}
                style={{
                  position: 'absolute',
                  top: '10px',
                  right: '10px',
                  backgroundColor: 'rgba(15, 23, 42, 0.6)',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'white',
                  cursor: 'pointer',
                  backdropFilter: 'blur(4px)',
                  transition: 'background-color 0.2s'
                }}
                title="Visualizar em tela cheia"
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(15, 23, 42, 0.8)'}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'rgba(15, 23, 42, 0.6)'}
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            )}

            {/* Duration */}
            {duration && (
              <div style={{
                position: 'absolute',
                bottom: '10px',
                right: '10px',
                backgroundColor: 'rgba(15, 23, 42, 0.6)',
                color: 'white',
                fontSize: '11px',
                padding: '2px 6px',
                borderRadius: '4px',
                backdropFilter: 'blur(4px)'
              }}>
                {duration}
              </div>
            )}
          </>
        ) : (
          <video 
            ref={videoRef}
            src={url} 
            controls 
            style={{ width: '100%', height: '100%', display: 'block', objectFit: 'contain' }}
          />
        )}
      </div>
      {cleanCaption && (
        <span style={{ fontSize: '14px', marginTop: '2px', whiteSpace: 'pre-wrap', color: 'inherit' }}>
          {cleanCaption}
        </span>
      )}
    </div>
  );
}
