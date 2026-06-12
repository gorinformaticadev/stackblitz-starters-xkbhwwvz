import React, { useState, useEffect } from 'react';

export default function LiveLocationMessage({ payload }: { payload: any }) {
  const { latitude, longitude, speed, lastUpdateAt } = payload;
  const [timeAgo, setTimeAgo] = useState('');
  
  // Update relative time roughly
  useEffect(() => {
    if (!lastUpdateAt) return;
    const updateTime = () => {
      const diff = Math.floor((new Date().getTime() - new Date(lastUpdateAt).getTime()) / 1000);
      if (diff < 60) setTimeAgo(`Atualizado há ${Math.max(0, diff)}s`);
      else setTimeAgo(`Atualizado há ${Math.floor(diff/60)}m`);
    };
    updateTime();
    const interval = setInterval(updateTime, 10000);
    return () => clearInterval(interval);
  }, [lastUpdateAt]);

  const mapUrl = `https://maps.google.com/maps?q=${latitude},${longitude}`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '240px', maxWidth: '300px' }}>
      <div 
        style={{ 
          display: 'flex', alignItems: 'center', gap: '12px',
          padding: '12px', backgroundColor: 'rgba(0,0,0,0.03)',
          borderRadius: '8px', border: '1px solid rgba(0,0,0,0.05)'
        }}
      >
        <div style={{
          width: '40px', height: '40px', borderRadius: '50%',
          backgroundColor: '#e2574c', display: 'flex', alignItems: 'center',
          justifyContent: 'center', color: 'white', fontSize: '20px',
          boxShadow: '0 0 0 4px rgba(226, 87, 76, 0.2)',
          animation: 'pulse 2s infinite'
        }}>
          📍
        </div>
        
        <div style={{ flex: 1 }}>
          <h4 style={{ margin: '0 0 4px 0', fontSize: '14px', color: 'var(--text-main)' }}>
            Localização ao vivo
          </h4>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            {timeAgo || "Compartilhando..."}
          </div>
          {speed !== undefined && (
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px', fontWeight: '500' }}>
              Velocidade: {speed} km/h
            </div>
          )}
        </div>
      </div>
      
      <button 
        onClick={() => window.open(mapUrl, '_blank')}
        style={{
          width: '100%', padding: '8px 0', borderRadius: '4px', border: 'none',
          backgroundColor: 'var(--wa-light-green)', color: 'var(--wa-green)',
          fontWeight: '600', cursor: 'pointer', fontSize: '13px',
          transition: 'opacity 0.2s'
        }}
        onMouseOver={e => (e.currentTarget.style.opacity = '0.8')}
        onMouseOut={e => (e.currentTarget.style.opacity = '1')}
      >
        Abrir mapa ao vivo
      </button>
      
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes pulse {
          0% { box-shadow: 0 0 0 0 rgba(226, 87, 76, 0.4); }
          70% { box-shadow: 0 0 0 8px rgba(226, 87, 76, 0); }
          100% { box-shadow: 0 0 0 0 rgba(226, 87, 76, 0); }
        }
      `}} />
    </div>
  );
}
