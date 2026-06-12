import React, { useState } from 'react';

interface PollOption {
  id: string;
  text: string;
  votes?: number;
}

interface PollMessagePayload {
  question: string;
  options: PollOption[];
  allowMultiple?: boolean;
}

export default function PollMessage({ payload }: { payload: PollMessagePayload }) {
  const { question, options, allowMultiple } = payload;
  const [votes, setVotes] = useState<Record<string, number>>(
    options.reduce((acc: Record<string, number>, opt: PollOption) => ({ ...acc, [opt.id]: opt.votes || 0 }), {})
  );
  const [userVotes, setUserVotes] = useState<Set<string>>(new Set());

  const totalVotes = Object.values(votes).reduce((a: number, b: number) => a + b, 0);

  const toggleVote = (optId: string) => {
    const newVotes = { ...votes };
    const newUserVotes = new Set(userVotes);
    
    if (newUserVotes.has(optId)) {
      newUserVotes.delete(optId);
      newVotes[optId]--;
    } else {
      if (!allowMultiple) {
        newUserVotes.forEach(id => {
          newVotes[id]--;
        });
        newUserVotes.clear();
      }
      newUserVotes.add(optId);
      newVotes[optId]++;
    }
    
    setVotes(newVotes);
    setUserVotes(newUserVotes);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: '240px', maxWidth: '300px', padding: '4px 2px' }}>
      <div style={{ fontWeight: 'bold', fontSize: '15px', display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
        <span>📊</span>
        <span>{question}</span>
      </div>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {options.map((opt: PollOption) => {
          const optVotes = votes[opt.id];
          const percentage = totalVotes > 0 ? (optVotes / totalVotes) * 100 : 0;
          const isVoted = userVotes.has(opt.id);
          
          return (
            <div 
              key={opt.id}
              onClick={() => toggleVote(opt.id)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                cursor: 'pointer',
                padding: '6px',
                borderRadius: '6px',
                transition: 'background-color 0.2s'
              }}
              onMouseOver={e => (e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.02)')}
              onMouseOut={e => (e.currentTarget.style.backgroundColor = 'transparent')}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '20px', height: '20px', borderRadius: allowMultiple ? '4px' : '50%',
                  border: `2px solid ${isVoted ? 'var(--wa-green)' : 'rgba(0,0,0,0.2)'}`,
                  backgroundColor: isVoted ? 'var(--wa-green)' : 'transparent',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'all 0.2s'
                }}>
                  {isVoted && <span style={{ color: 'white', fontSize: '14px' }}>✓</span>}
                </div>
                <div style={{ flex: 1, fontWeight: isVoted ? '600' : '500', color: isVoted ? 'var(--wa-green)' : 'var(--text-main)', transition: 'color 0.2s' }}>
                  {opt.text}
                </div>
                {optVotes > 0 && (
                  <div style={{ fontSize: '13px', color: 'var(--text-secondary)', minWidth: '24px', textAlign: 'right' }}>
                    {optVotes}
                  </div>
                )}
              </div>
              
              <div style={{ width: '100%', height: '6px', backgroundColor: 'rgba(0,0,0,0.05)', borderRadius: '3px', overflow: 'hidden' }}>
                <div style={{ width: `${percentage}%`, height: '100%', backgroundColor: isVoted ? 'var(--wa-green)' : 'var(--wa-light-green)', transition: 'width 0.4s ease-out, background-color 0.2s' }} />
              </div>
            </div>
          );
        })}
      </div>
      
      <div style={{ fontSize: '11px', color: 'var(--text-secondary)', textAlign: 'center', borderTop: '1px solid rgba(0,0,0,0.05)', paddingTop: '8px' }}>
        {totalVotes} voto{totalVotes !== 1 && 's'}
      </div>
    </div>
  );
}
