import React from 'react';
import TextMessage from './TextMessage';

interface TemplateButton {
  id?: string;
  type?: 'url' | 'phone' | 'quick_reply';
  text: string;
  url?: string;
}

interface TemplateMessagePayload {
  header?: string;
  body?: string;
  footer?: string;
  imageUrl?: string;
  videoUrl?: string;
  buttons?: TemplateButton[];
}

export default function TemplateMessage({ payload }: { payload: TemplateMessagePayload }) {
  const { header, body, footer, buttons, imageUrl, videoUrl } = payload;
  
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minWidth: '240px', maxWidth: '300px' }}>
      <div style={{ padding: '4px 2px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div style={{ 
          fontSize: '11px', fontWeight: 'bold', color: 'var(--wa-teal)', 
          display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px',
          backgroundColor: 'var(--wa-light-green)', padding: '2px 8px', borderRadius: '12px',
          width: 'fit-content'
        }}>
          <span>📢</span> Oficial
        </div>
        {imageUrl && (
          <img 
            src={imageUrl} 
            alt="Header" 
            style={{ width: '100%', height: 'auto', borderRadius: '8px', marginBottom: '4px', display: 'block', objectFit: 'cover' }} 
          />
        )}
        {videoUrl && (
          <video 
            src={videoUrl} 
            controls 
            style={{ width: '100%', height: 'auto', borderRadius: '8px', marginBottom: '4px', display: 'block' }} 
          />
        )}
        {header && <div style={{ fontWeight: 'bold', fontSize: '15px' }}>{header}</div>}
        {body && <TextMessage payload={{ text: body }} />}
        {footer && <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{footer}</div>}
      </div>
      
      {buttons && buttons.length > 0 && (() => {
        const handleButtonClick = (btn: TemplateButton) => {
          if (btn.url) {
            window.open(btn.url, '_blank');
            return;
          }
          
          if (!btn.id) return;
          
          try {
            const params = JSON.parse(btn.id);
            if (params.payment_settings) {
              const pix = params.payment_settings[0]?.pix_static_code;
              const amountValue = params.total_amount?.value;
              const amountOffset = params.total_amount?.offset || 1000;
              const amount = amountValue !== undefined ? (amountValue / amountOffset).toLocaleString('pt-BR', { style: 'currency', currency: params.currency || 'BRL' }) : 'Não informado';
              
              if (pix?.key) {
                navigator.clipboard.writeText(pix.key);
                alert(`Solicitação de PIX:\nValor: ${amount}\nFavorecido: ${pix.merchant_name || 'Não informado'}\nChave PIX: ${pix.key}\n\nChave PIX copiada para a área de transferência!`);
              } else {
                alert(`Solicitação de PIX:\nValor: ${amount}\nFavorecido: ${pix?.merchant_name || 'Não informado'}\n(Não há chave PIX disponível para cópia)`);
              }
            } else if (params.flow_id) {
              alert(`WhatsApp Flow:\nID do Fluxo: ${params.flow_id}\nAção: ${params.flow_action || 'navigate'}\nTela: ${params.flow_action_payload?.screen || 'Não informado'}`);
            } else if (params.phone_number) {
              navigator.clipboard.writeText(params.phone_number);
              alert(`Telefone para contato:\nNúmero: ${params.phone_number}\n\nNúmero copiado para a área de transferência!`);
            }
          } catch {
            // Se falhar o parse, apenas executa sem erros
          }
        };

        return (
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: '8px' }}>
            {buttons.map((btn: TemplateButton, idx: number) => (
              <button
                key={btn.id || idx}
                onClick={() => handleButtonClick(btn)}
                style={{
                  padding: '12px',
                  backgroundColor: 'transparent',
                  color: 'var(--wa-teal)',
                  border: 'none',
                  borderTop: '1px solid rgba(0,0,0,0.05)',
                  cursor: 'pointer',
                  fontWeight: '600',
                  fontSize: '14px',
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: '8px',
                  transition: 'background-color 0.2s'
                }}
                onMouseOver={(e: React.MouseEvent<HTMLButtonElement>) => (e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.03)')}
                onMouseOut={(e: React.MouseEvent<HTMLButtonElement>) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                {btn.type === 'url' && <span>🔗</span>}
                {btn.type === 'phone' && <span>📞</span>}
                {btn.text}
              </button>
            ))}
          </div>
        );
      })()}
    </div>
  );
}
