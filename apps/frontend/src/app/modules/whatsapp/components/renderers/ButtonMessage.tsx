import React, { useState } from 'react';
import TextMessage from './TextMessage';

interface WhatsAppButton {
  id: string;
  text: string;
}

interface ButtonMessagePayload {
  header?: string;
  body?: string;
  footer?: string;
  imageUrl?: string;
  videoUrl?: string;
  buttons: WhatsAppButton[];
}

export default function ButtonMessage({ payload }: { payload: ButtonMessagePayload }) {
  const { header, body, footer, buttons, imageUrl, videoUrl } = payload;
  const [selectedBtn, setSelectedBtn] = useState<string | null>(null);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minWidth: '240px', maxWidth: '300px' }}>
      <div style={{ padding: '2px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {imageUrl && (
          <img 
            src={imageUrl} 
            alt="Header Image" 
            style={{ width: '100%', height: 'auto', borderRadius: '8px', marginBottom: '6px', display: 'block', objectFit: 'cover' }} 
          />
        )}
        {videoUrl && (
          <video 
            src={videoUrl} 
            controls 
            style={{ width: '100%', height: 'auto', borderRadius: '8px', marginBottom: '6px', display: 'block' }} 
          />
        )}
        {header && <div style={{ fontWeight: '600', fontSize: '14px' }}>{header}</div>}
        {body && <TextMessage payload={{ text: body }} />}
        {footer && <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{footer}</div>}
      </div>
      
      {buttons && buttons.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: '8px' }}>
          {buttons.map((btn: WhatsAppButton, idx: number) => {
            const isSelected = selectedBtn === btn.id;
            const isDisabled = selectedBtn !== null && !isSelected;
            
            return (
              <button
                key={btn.id || idx}
                onClick={() => !selectedBtn && setSelectedBtn(btn.id)}
                disabled={isDisabled}
                style={{
                  padding: '12px',
                  backgroundColor: isSelected ? 'var(--wa-light-green)' : 'transparent',
                  color: isSelected ? 'var(--wa-green)' : 'var(--wa-teal)',
                  border: 'none',
                  borderTop: '1px solid rgba(0,0,0,0.05)',
                  cursor: isDisabled ? 'default' : 'pointer',
                  fontWeight: '600',
                  fontSize: '14px',
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: '8px',
                  opacity: isDisabled ? 0.5 : 1,
                  transition: 'all 0.2s'
                }}
                onMouseOver={e => !isDisabled && !isSelected && (e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.03)')}
                onMouseOut={e => !isDisabled && !isSelected && (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                {isSelected && <span>✓</span>}
                {btn.text}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
