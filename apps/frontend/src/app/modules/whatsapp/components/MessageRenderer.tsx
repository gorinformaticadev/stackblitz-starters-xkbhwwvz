import React from 'react';
import { messageRenderers } from './renderers/Registry';

export default function MessageRenderer({ message }: { message: any }) {
  if (!message || !message.type) {
    return null;
  }

  const Renderer = (messageRenderers as any)[message.type];

  if (!Renderer) {
    return (
      <div className={`message-bubble ${message.direction}`}>
        <em>Mensagem recebida não suportada na plataforma, veja no seu celular. Message type: {message.type || 'unknown'}</em>
      </div>
    );
  }

  const isTransparent = message.type === 'sticker';
  const bubbleClass = `message-bubble ${message.direction} ${isTransparent ? 'transparent-bubble' : ''}`;

  return (
    <div className={bubbleClass} style={{ position: 'relative' }}>
      {/* Encaminhada */}
      {message.forwarded && (
        <div style={{ fontSize: '11px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px', fontStyle: 'italic' }}>
          <span>↪</span> Encaminhada
        </div>
      )}

      {/* Respondendo a... */}
      {message.contextInfo && message.contextInfo.quotedMessage && (
        <div style={{
          backgroundColor: 'rgba(0,0,0,0.05)',
          borderLeft: `4px solid ${message.direction === 'outgoing' ? 'var(--wa-teal)' : 'var(--wa-green)'}`,
          borderRadius: '4px',
          padding: '6px 8px',
          marginBottom: '6px',
          cursor: 'pointer',
          fontSize: '13px'
        }}>
          <div style={{ color: message.direction === 'outgoing' ? 'var(--wa-teal)' : 'var(--wa-green)', fontWeight: 'bold', marginBottom: '2px' }}>
            {message.contextInfo.participant || "Contato"}
          </div>
          <div style={{ color: 'var(--text-secondary)', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {message.contextInfo.quotedMessage}
          </div>
        </div>
      )}

      <Renderer payload={message.payload} metadata={message.metadata} />
      
      {message.time && <div className="message-time">{message.time}</div>}

      {/* Reações */}
      {message.reactions && message.reactions.length > 0 && (
        <div style={{
          position: 'absolute',
          bottom: '-12px',
          right: message.direction === 'outgoing' ? '8px' : 'auto',
          left: message.direction === 'incoming' ? '8px' : 'auto',
          backgroundColor: 'var(--bubble-in)',
          border: '1px solid rgba(0,0,0,0.05)',
          borderRadius: '12px',
          padding: '2px 6px',
          display: 'flex',
          gap: '4px',
          fontSize: '12px',
          boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
          zIndex: 2
        }}>
          {message.reactions.map((r: any, i: number) => (
            <span key={i} style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
              {r.emoji} {r.count > 1 ? <span style={{fontSize: '10px', color: 'var(--text-secondary)'}}>{r.count}</span> : ''}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
