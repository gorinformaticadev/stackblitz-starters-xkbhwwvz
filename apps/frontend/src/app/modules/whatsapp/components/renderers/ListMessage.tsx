import React, { useState } from 'react';
import TextMessage from './TextMessage';

interface ListRow {
  id: string;
  title: string;
  description?: string;
}

interface ListSection {
  title?: string;
  rows: ListRow[];
}

interface ListMessagePayload {
  header?: string;
  body?: string;
  footer?: string;
  buttonText?: string;
  sections: ListSection[];
}

export default function ListMessage({ payload }: { payload: ListMessagePayload }) {
  const { header, body, footer, buttonText, sections } = payload;
  const [isOpen, setIsOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<string | null>(null);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minWidth: '240px', maxWidth: '300px' }}>
      <div style={{ padding: '2px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {header && <div style={{ fontWeight: '600', fontSize: '14px' }}>{header}</div>}
        {body && <TextMessage payload={{ text: body }} />}
        {footer && <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{footer}</div>}
      </div>
      
      <div style={{ marginTop: '8px' }}>
        {!isOpen && !selectedItem ? (
          <button
            onClick={() => setIsOpen(true)}
            style={{
              width: '100%', padding: '10px', borderRadius: '4px', border: 'none',
              backgroundColor: 'rgba(0,0,0,0.05)', color: 'var(--wa-teal)',
              fontWeight: '600', cursor: 'pointer', fontSize: '14px',
              display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px',
              transition: 'background-color 0.2s'
            }}
            onMouseOver={e => (e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.08)')}
            onMouseOut={e => (e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.05)')}
          >
            ▼ {buttonText || "Ver opções"}
          </button>
        ) : selectedItem ? (
          <div style={{ padding: '10px', backgroundColor: 'var(--wa-light-green)', color: 'var(--wa-green)', borderRadius: '4px', textAlign: 'center', fontWeight: 'bold', fontSize: '14px' }}>
            ✓ {selectedItem}
          </div>
        ) : (
          <div style={{ border: '1px solid rgba(0,0,0,0.1)', borderRadius: '8px', overflow: 'hidden', backgroundColor: 'var(--bg-app)', marginTop: '4px' }}>
            <div style={{ padding: '10px 12px', backgroundColor: 'rgba(0,0,0,0.03)', fontWeight: 'bold', borderBottom: '1px solid rgba(0,0,0,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '13px' }}>Opções</span>
              <button onClick={() => setIsOpen(false)} style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: '14px', color: 'var(--text-secondary)', padding: '4px' }}>✕</button>
            </div>
            <div style={{ maxHeight: '200px', overflowY: 'auto' }}>
              {sections?.map((section: ListSection, sIdx: number) => (
                <div key={sIdx}>
                  {section.title && <div style={{ padding: '6px 12px', fontSize: '11px', fontWeight: 'bold', color: 'var(--text-secondary)', backgroundColor: 'rgba(0,0,0,0.02)', textTransform: 'uppercase' }}>{section.title}</div>}
                  {section.rows?.map((row: ListRow, rIdx: number) => (
                    <div 
                      key={row.id || rIdx}
                      onClick={() => setSelectedItem(row.title)}
                      style={{ padding: '10px 12px', borderBottom: '1px solid rgba(0,0,0,0.05)', cursor: 'pointer', transition: 'background-color 0.2s' }}
                      onMouseOver={e => (e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.03)')}
                      onMouseOut={e => (e.currentTarget.style.backgroundColor = 'transparent')}
                    >
                      <div style={{ fontWeight: '500', color: 'var(--text-main)', fontSize: '14px' }}>{row.title}</div>
                      {row.description && <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>{row.description}</div>}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
