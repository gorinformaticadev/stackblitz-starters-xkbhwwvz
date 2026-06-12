import React from 'react';
import { MediaPreview } from '../media/MediaPreview';

interface ImageMessagePayload {
  url: string;
  caption?: string;
  thumbnail?: string;
  fileName?: string;
  size?: string;
  extension?: string;
  messageId?: string;
  onPreview?: () => void;
}

export default function ImageMessage({ payload }: { payload: ImageMessagePayload }) {
  const { url, caption, thumbnail, fileName, size, extension, messageId, onPreview } = payload;
  
  // O mimeType genérico para a mídia com base na extensão recebida
  const mimeType = extension ? `image/${extension}` : 'image/jpeg';

  return (
    <MediaPreview
      url={url || thumbnail || ''}
      mimeType={mimeType}
      filename={fileName || (url ? url.split('/').pop() : undefined)}
      caption={caption}
      size={size}
      messageId={messageId}
      onClick={onPreview}
    />
  );
}

