import React from 'react';

interface StickerMessagePayload {
  url: string;
}

export default function StickerMessage({ payload }: { payload: StickerMessagePayload }) {
  const { url } = payload;

  return (
    <div style={{ maxWidth: '160px', minWidth: '100px' }}>
      <img 
        src={url} 
        alt="Sticker" 
        style={{ width: '100%', height: 'auto', display: 'block', objectFit: 'contain', filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.1))' }} 
        loading="lazy"
        onError={() => {
          console.warn('[StickerImageLoadError]', url);
        }}
      />
    </div>
  );
}
