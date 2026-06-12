import React from 'react';

interface ProductMessagePayload {
  imageUrl?: string;
  title: string;
  price: string | number;
  currency?: string;
  description?: string;
}

export default function ProductMessage({ payload }: { payload: ProductMessagePayload }) {
  const { imageUrl, title, price, currency, description } = payload;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxWidth: '300px' }}>
      <div 
        style={{ 
          backgroundColor: 'var(--bg-app)', 
          borderRadius: '8px', 
          overflow: 'hidden',
          border: '1px solid rgba(0,0,0,0.05)',
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
        }}
      >
        {imageUrl ? (
          <img 
            src={imageUrl} 
            alt={title} 
            style={{ width: '100%', height: '180px', objectFit: 'cover', display: 'block', backgroundColor: '#f0f0f0' }} 
          />
        ) : (
          <div style={{ width: '100%', height: '180px', backgroundColor: '#f0f0f0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '32px' }}>📦</div>
        )}
        
        <div style={{ padding: '12px' }}>
          <h4 style={{ margin: '0 0 4px 0', fontSize: '15px', color: 'var(--text-main)' }}>
            {title || "Produto"}
          </h4>
          <div style={{ fontSize: '16px', fontWeight: 'bold', color: 'var(--text-main)', marginBottom: '4px' }}>
            {currency || 'R$'} {price}
          </div>
          {description && (
            <p style={{ margin: '0', fontSize: '12px', color: 'var(--text-secondary)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: '1.4' }}>
              {description}
            </p>
          )}
        </div>
      </div>
      
      <button 
        style={{
          width: '100%', padding: '10px 0', borderRadius: '4px', border: 'none',
          backgroundColor: 'var(--wa-light-green)', color: 'var(--wa-green)',
          fontWeight: '600', cursor: 'pointer', fontSize: '14px',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
          transition: 'background-color 0.2s'
        }}
        onMouseOver={(e: React.MouseEvent<HTMLButtonElement>) => {
          e.currentTarget.style.backgroundColor = 'var(--wa-green)';
          e.currentTarget.style.color = 'white';
        }}
        onMouseOut={(e: React.MouseEvent<HTMLButtonElement>) => {
          e.currentTarget.style.backgroundColor = 'var(--wa-light-green)';
          e.currentTarget.style.color = 'var(--wa-green)';
        }}
      >
        <span style={{ fontSize: '16px' }}>🛒</span> Ver produto
      </button>
    </div>
  );
}
