import React, { useState, useRef, useEffect } from 'react';

export default function AudioMessage({ payload }: { payload: any }) {
  const { url, duration } = payload;
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [progress, setProgress] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(null);

  const togglePlay = () => {
    if (isPlaying) {
      audioRef.current?.pause();
      setIsPlaying(false);
    } else {
      audioRef.current?.play().catch(e => console.error("Audio play failed:", e));
      setIsPlaying(true);
    }
  };

  const changeSpeed = () => {
    const nextSpeed = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
    setSpeed(nextSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    }
  };

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const updateProgress = () => {
      setProgress((audio.currentTime / audio.duration) * 100);
    };

    const onEnded = () => {
      setIsPlaying(false);
      setProgress(0);
    };

    audio.addEventListener('timeupdate', updateProgress);
    audio.addEventListener('ended', onEnded);
    
    return () => {
      audio.removeEventListener('timeupdate', updateProgress);
      audio.removeEventListener('ended', onEnded);
    };
  }, []);

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: '240px', padding: '4px 0' }}>
      <button 
        onClick={togglePlay}
        style={{
          width: '40px', height: '40px', borderRadius: '50%', border: 'none',
          backgroundColor: 'var(--wa-teal)', color: 'white', display: 'flex',
          alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
          flexShrink: 0, fontSize: '18px', paddingLeft: isPlaying ? '0' : '4px' // Optical center for play icon
        }}
      >
        {isPlaying ? '⏸' : '▶'}
      </button>
      
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {/* Progress Bar */}
        <div style={{ width: '100%', height: '4px', backgroundColor: 'var(--wa-light-green)', borderRadius: '2px', position: 'relative' }}>
          <div style={{ position: 'absolute', left: 0, top: 0, height: '100%', width: `${progress}%`, backgroundColor: 'var(--wa-teal)', borderRadius: '2px' }} />
          <div style={{ position: 'absolute', left: `${progress}%`, top: '50%', transform: 'translate(-50%, -50%)', width: '10px', height: '10px', backgroundColor: 'var(--wa-teal)', borderRadius: '50%' }} />
        </div>
        
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-secondary)' }}>
          <span>{duration || "0:00"}</span>
        </div>
      </div>

      {url && <audio ref={audioRef} src={url} preload="metadata" style={{ display: 'none' }} />}

      <button 
        onClick={changeSpeed}
        style={{
          border: 'none', background: 'transparent', fontSize: '12px',
          color: 'var(--text-secondary)', cursor: 'pointer',
          padding: '4px 8px', borderRadius: '12px', backgroundColor: 'rgba(0,0,0,0.05)',
          fontWeight: '600', width: '44px', textAlign: 'center'
        }}
      >
        {speed}x
      </button>
    </div>
  );
}
