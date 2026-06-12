import React from 'react';
import TextMessage from './TextMessage';

export default function LinkPreviewMessage({ payload }: { payload: any }) {
  const { url, title, description, thumbnail, domain, text } = payload;

  if (!title && !description && !thumbnail) {
    // Fallback if no preview metadata
    return <TextMessage payload={{ text: text || url }} />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {text && <TextMessage payload={{ text }} />}
      <a 
        href={url} 
        target="_blank" 
        rel="noopener noreferrer"
        style={{
          display: 'block',
          textDecoration: 'none',
          color: 'inherit',
          backgroundColor: 'rgba(0,0,0,0.03)',
          borderRadius: '8px',
          overflow: 'hidden',
          border: '1px solid rgba(0,0,0,0.05)',
          marginTop: text ? '4px' : '0'
        }}
      >
        {thumbnail && (
          <img 
            src={thumbnail} 
            alt={title || "Link Preview"} 
            style={{ width: '100%', height: '140px', objectFit: 'cover', display: 'block' }} 
          />
        )}
        <div style={{ padding: '10px 12px' }}>
          <h4 style={{ margin: '0 0 4px 0', fontSize: '14px', fontWeight: '600', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {title || domain}
          </h4>
          {description && (
            <p style={{ margin: '0 0 6px 0', fontSize: '12px', color: 'var(--text-secondary)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
              {description}
            </p>
          )}
          {domain && (
            <span style={{ fontSize: '11px', color: 'var(--text-secondary)', opacity: 0.8, textTransform: 'lowercase' }}>
              {domain}
            </span>
          )}
        </div>
      </a>
    </div>
  );
}
