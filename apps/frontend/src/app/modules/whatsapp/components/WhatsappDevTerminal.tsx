'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { Terminal, X, Trash2, Zap, Filter, Copy, ChevronDown, ChevronRight } from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from '@/contexts/AuthContext';

// Chave de criptografia derivada do fingerprint do navegador
const getEncryptionKey = async (): Promise<string> => {
  if (typeof window === 'undefined') return 'fallback-key-32-chars-long-12345';
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return 'fallback-key-32-chars-long-12345';
    ctx.textBaseline = 'top';
    ctx.font = '14px Arial';
    ctx.fillText('Browser fingerprint', 2, 2);
    const fingerprint = canvas.toDataURL();
    const encoder = new TextEncoder();
    const data = encoder.encode(fingerprint);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('').substring(0, 32);
  } catch {
    return 'fallback-key-32-chars-long-12345';
  }
};

const encrypt = async (text: string): Promise<string> => {
  try {
    const key = await getEncryptionKey();
    let result = '';
    for (let i = 0; i < text.length; i++) {
      result += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
    }
    return btoa(result);
  } catch {
    return btoa(text);
  }
};

const decrypt = async (encryptedText: string): Promise<string> => {
  try {
    const key = await getEncryptionKey();
    const text = atob(encryptedText);
    let result = '';
    for (let i = 0; i < text.length; i++) {
      result += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
    }
    return result;
  } catch {
    try { return atob(encryptedText); } catch { return ''; }
  }
};

const getToken = async (): Promise<string | null> => {
  if (typeof window !== 'undefined') {
    try {
      const cookies = document.cookie.split(';');
      const tokenCookie = cookies.find((c) => c.trim().startsWith('accessToken='));
      if (tokenCookie) return tokenCookie.split('=')[1];
    } catch { }
    const encrypted = sessionStorage.getItem('@App:token');
    if (encrypted) return await decrypt(encrypted);
  }
  return null;
};

const instanceId = typeof window !== 'undefined'
  ? (window as any).__wsTerminalInstanceId || ((window as any).__wsTerminalInstanceId = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`)
  : 'SSR';
let globalMountCount = 0;

// ── Collapsible JSON tree node ────────────────────────────────────────────────
function JsonNode({ label, value, depth = 0 }: { label?: string; value: any; depth?: number }) {
  const [open, setOpen] = useState(depth < 2);
  const isObj = value !== null && typeof value === 'object';
  const isArr = Array.isArray(value);
  const indent = depth * 16;

  const typeColor = () => {
    if (value === null) return 'text-red-400';
    if (typeof value === 'boolean') return 'text-yellow-400';
    if (typeof value === 'number') return 'text-blue-300';
    if (typeof value === 'string') return 'text-green-300';
    return 'text-gray-300';
  };

  if (!isObj) {
    return (
      <div className="flex items-start" style={{ marginLeft: indent }}>
        {label && <span className="text-purple-300 mr-1">{label}:</span>}
        <span className={typeColor()}>{JSON.stringify(value)}</span>
      </div>
    );
  }

  const keys = Object.keys(value);
  const preview = isArr ? `Array(${keys.length})` : `{${keys.slice(0, 3).join(', ')}${keys.length > 3 ? '...' : ''}}`;

  return (
    <div style={{ marginLeft: indent }}>
      <button
        className="flex items-center gap-1 text-left hover:bg-white/5 rounded px-1 w-full"
        onClick={() => setOpen(o => !o)}
      >
        {open ? <ChevronDown size={10} className="text-gray-500 flex-shrink-0" /> : <ChevronRight size={10} className="text-gray-500 flex-shrink-0" />}
        {label && <span className="text-purple-300">{label}:</span>}
        <span className="text-gray-400 text-xs ml-1">{preview}</span>
      </button>
      {open && keys.map(k => (
        <JsonNode key={k} label={k} value={value[k]} depth={depth + 1} />
      ))}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export function WhatsappDevTerminal() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'raw' | 'inspector'>('raw');
  const [isOpen, setIsOpen] = useState(false);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [rawEvents, setRawEvents] = useState<any[]>([]);
  const [inspectorEvents, setInspectorEvents] = useState<any[]>([]);
  const [filter, setFilter] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<any | null>(null);
  const [tenantId, setTenantId] = useState<string>('');
  const [isConnected, setIsConnected] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);

  // Toggle shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.altKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        setIsOpen(prev => !prev);
        setActiveTab('raw');
      }
      if (e.ctrlKey && e.altKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setIsOpen(prev => !prev);
        setActiveTab('inspector');
      }
    };
    const handleCustomToggle = () => setIsOpen(prev => !prev);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('toggle-whatsapp-terminal', handleCustomToggle);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('toggle-whatsapp-terminal', handleCustomToggle);
    };
  }, []);

  // Socket connection
  useEffect(() => {
    globalMountCount++;
    const currentMount = globalMountCount;
    let newSocket: Socket | null = null;
    let active = true;

    console.log('[WS_LIFECYCLE_TRACE] useEffect hook mount in WhatsappDevTerminal.tsx', { instanceId, mountCount: currentMount, timestamp: Date.now() });

    const initSocket = async () => {
      let tenantStr = user?.tenantId || '';
      const isSuperAdmin = user?.role === 'SUPER_ADMIN';
      if (tenantStr) setTenantId(tenantStr);
      if (!tenantStr && !isSuperAdmin) {
        console.log('[WS-TERMINAL-DEBUG] Connection skipped: No valid tenantId and user is not Super Admin');
        return;
      }

      const token = await getToken();
      if (!active) return;

      const backendUrl = process.env.NEXT_PUBLIC_API_URL || '/api';
      const baseUrl = backendUrl.replace(/\/api$/, '') || 'http://localhost:4000';
      console.log('[WS-TERMINAL-DEBUG] Connecting terminal socket to:', baseUrl, 'with tenant:', tenantStr);

      newSocket = io(`${baseUrl}/whatsapp`, {
        path: '/socket.io',
        withCredentials: true,
        transports: ['websocket', 'polling'],
        query: { tenantId: tenantStr },
        auth: { token }
      });

      socketRef.current = newSocket;

      newSocket.on('connect', () => {
        setIsConnected(true);
        console.log('[WS_LIFECYCLE_TRACE] Terminal connected successfully', { socketId: newSocket?.id, instanceId, mountCount: currentMount });
      });
      newSocket.on('disconnect', () => {
        setIsConnected(false);
        console.log('[WS_LIFECYCLE_TRACE] Terminal disconnected', { socketId: newSocket?.id, instanceId, mountCount: currentMount });
      });
      newSocket.on('connect_error', (err) => {
        console.error('[WS-TERMINAL-DEBUG] Erro de conexão no WebSocket do WhatsApp:', err.message);
      });

      // Raw events (existing)
      newSocket.on('raw_event', (data: any) => {
        const eventId = data?.key?.id || data?.id || `raw_${Date.now()}`;
        console.log('[WS_RECEIVE_TRACE] raw_event received in Terminal', { eventId, socketId: newSocket?.id, instanceId, mountCount: currentMount, timestamp: Date.now() });
        setRawEvents(prev => {
          // Evita duplicados na UI
          const isDuplicate = prev.some(e => (e.key?.id || e.id) === eventId);
          if (isDuplicate) return prev;
          const next = [...prev, { ...data, _receivedAt: new Date().toISOString() }];
          return next.length > 100 ? next.slice(next.length - 100) : next;
        });
      });

      // Baileys Inspector events (new — requires ENABLE_BAILEYS_INSPECTOR=true)
      newSocket.on('baileys_raw_event', (data: any) => {
        console.log('[BaileysInspector] baileys_raw_event received', { event: data?._baileys_event, keys: data?.payload?.msg?.message ? Object.keys(data.payload.msg.message) : [] });
        setInspectorEvents(prev => {
          // Evita duplicados na UI (ex: quando o usuário está nas salas de tenant e superadmin simultaneamente)
          const msgId = data.payload?.msg?.key?.id;
          if (msgId) {
            const isDuplicate = prev.some(e => e.payload?.msg?.key?.id === msgId && e._baileys_event === data._baileys_event);
            if (isDuplicate) return prev;
          }
          const next = [...prev, data];
          return next.length > 200 ? next.slice(next.length - 200) : next;
        });
      });
    };

    initSocket();

    return () => {
      active = false;
      console.log('[WS_LIFECYCLE_TRACE] useEffect hook cleanup in WhatsappDevTerminal.tsx', { instanceId, mountCount: currentMount, socketId: newSocket?.id, timestamp: Date.now() });
      if (newSocket) {
        newSocket.off('connect');
        newSocket.off('disconnect');
        newSocket.off('connect_error');
        newSocket.off('raw_event');
        newSocket.off('baileys_raw_event');
        newSocket.disconnect();
        console.log('[WS-TERMINAL-DEBUG] Disconnected on cleanup');
      }
    };
  }, [user]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [rawEvents, inspectorEvents, isOpen]);

  const copyToClipboard = (data: any) => {
    navigator.clipboard.writeText(JSON.stringify(data, null, 2)).catch(() => {});
  };

  const filteredInspector = inspectorEvents.filter(e => {
    if (!filter) return true;
    const str = JSON.stringify(e).toLowerCase();
    return str.includes(filter.toLowerCase());
  });

  return (
    <>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
          <div className="bg-[#1e1e1e] w-full max-w-5xl h-[85vh] rounded-lg shadow-2xl flex flex-col border border-gray-700 overflow-hidden">

            {/* Header */}
            <div className="flex items-center justify-between bg-[#2d2d2d] px-4 py-2 border-b border-gray-700 flex-shrink-0">
              <div className="flex items-center gap-3">
                <Terminal size={18} className="text-gray-300" />
                {/* Tabs */}
                <div className="flex border border-gray-600 rounded overflow-hidden text-xs">
                  <button
                    onClick={() => setActiveTab('raw')}
                    className={`px-3 py-1 font-mono ${activeTab === 'raw' ? 'bg-green-600 text-white' : 'text-gray-400 hover:text-white'}`}
                  >
                    Raw Events <kbd className="opacity-50 ml-1">Ctrl+Alt+T</kbd>
                  </button>
                  <button
                    onClick={() => setActiveTab('inspector')}
                    className={`px-3 py-1 font-mono flex items-center gap-1 ${activeTab === 'inspector' ? 'bg-yellow-600 text-white' : 'text-gray-400 hover:text-white'}`}
                  >
                    <Zap size={11} /> Payload Inspector <kbd className="opacity-50 ml-1">Ctrl+Alt+P</kbd>
                  </button>
                </div>
                <span className={`text-[10px] px-2 py-0.5 rounded-full ${isConnected ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                  {isConnected ? '● Conectado' : '○ Desconectado'}
                </span>
              </div>
              <div className="flex items-center gap-3">
                {activeTab === 'inspector' && (
                  <input
                    className="bg-[#1e1e1e] border border-gray-600 rounded px-2 py-0.5 text-xs text-gray-300 w-44 font-mono"
                    placeholder="Filtrar... (viewOnce, image...)"
                    value={filter}
                    onChange={e => setFilter(e.target.value)}
                  />
                )}
                <button
                  onClick={() => activeTab === 'raw' ? setRawEvents([]) : setInspectorEvents([])}
                  className="text-gray-400 hover:text-white" title="Limpar"
                ><Trash2 size={16} /></button>
                <button onClick={() => setIsOpen(false)} className="text-gray-400 hover:text-white"><X size={20} /></button>
              </div>
            </div>

            {/* ── RAW EVENTS TAB ──────────────────────────────────────────── */}
            {activeTab === 'raw' && (
              <div ref={scrollRef} className="flex-1 overflow-auto p-4 font-mono text-sm bg-[#1e1e1e]">
                {rawEvents.length === 0 ? (
                  <div className="text-gray-500 italic">Aguardando eventos raw_event... (Envie uma mensagem pelo celular para testar)</div>
                ) : (
                  rawEvents.map((evt, idx) => (
                    <div key={idx} className="mb-4 border-b border-gray-800 pb-4">
                      <div className="text-green-400 mb-1 flex items-center gap-2">
                        <span>[{evt._receivedAt || new Date().toLocaleTimeString()}] raw_event</span>
                        <button onClick={() => copyToClipboard(evt)} className="text-gray-500 hover:text-white">
                          <Copy size={11} />
                        </button>
                      </div>
                      <pre className="text-gray-300 whitespace-pre-wrap break-all text-xs">
                        {JSON.stringify(evt, null, 2)}
                      </pre>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* ── PAYLOAD INSPECTOR TAB ───────────────────────────────────── */}
            {activeTab === 'inspector' && (
              <div className="flex flex-1 overflow-hidden">
                {/* Event list */}
                <div className="w-64 border-r border-gray-700 overflow-auto flex-shrink-0 bg-[#252526]">
                  {filteredInspector.length === 0 ? (
                    <div className="p-4 text-gray-500 text-xs font-mono">
                      {inspectorEvents.length === 0
                        ? <>Nenhum evento capturado.<br /><br />Ative no backend:<br /><code className="text-yellow-400">ENABLE_BAILEYS_INSPECTOR=true</code><br />no arquivo <code>.env</code><br /><br />Depois reinicie o backend e envie uma mensagem.</>
                        : 'Nenhum resultado para o filtro.'}
                    </div>
                  ) : (
                    filteredInspector.map((evt, idx) => {
                      const topKeys = evt.payload?.msg?.message ? Object.keys(evt.payload.msg.message) : [];
                      const isViewOnce = topKeys.some((k: string) => k.toLowerCase().includes('viewonce'));
                      const msgId = evt.payload?.msg?.key?.id || '—';
                      const fromMe = evt.payload?.msg?.key?.fromMe;
                      const upsertType = evt.payload?.type || '?';
                      return (
                        <button
                          key={idx}
                          onClick={() => setSelectedEvent(evt)}
                          className={`w-full text-left px-3 py-2 border-b border-gray-700 hover:bg-white/5 ${selectedEvent === evt ? 'bg-yellow-500/10 border-l-2 border-l-yellow-400' : ''}`}
                        >
                          <div className="flex items-center gap-1 mb-0.5">
                            {isViewOnce && <span className="text-yellow-400 text-[9px] font-bold bg-yellow-400/10 px-1 rounded">VIEW-ONCE</span>}
                            <span className="text-[10px] text-gray-500">{upsertType}</span>
                            {fromMe !== undefined && (
                              <span className={`text-[9px] px-1 rounded ${fromMe ? 'text-blue-400 bg-blue-400/10' : 'text-gray-400 bg-gray-400/10'}`}>
                                {fromMe ? 'out' : 'in'}
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[10px] text-gray-300 truncate">{msgId}</div>
                          <div className="text-[9px] text-gray-500 truncate">{topKeys.slice(0, 3).join(', ')}</div>
                          <div className="text-[9px] text-gray-600">{new Date(evt._captured_at).toLocaleTimeString()}</div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Detail panel */}
                <div className="flex-1 overflow-auto p-4 font-mono text-xs bg-[#1e1e1e]">
                  {selectedEvent ? (
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="text-yellow-400 font-bold text-sm flex items-center gap-2">
                          <Zap size={14} />
                          {selectedEvent._baileys_event}
                          <span className="text-gray-500 font-normal text-xs">{selectedEvent._captured_at}</span>
                        </div>
                        <button
                          onClick={() => copyToClipboard(selectedEvent)}
                          className="flex items-center gap-1 text-gray-400 hover:text-white text-xs border border-gray-600 px-2 py-1 rounded"
                        >
                          <Copy size={11} /> Copiar JSON
                        </button>
                      </div>

                      {/* Top-level message keys highlight */}
                      {selectedEvent.payload?.msg?.message && (
                        <div className="mb-3 p-2 bg-gray-800 rounded border border-gray-700">
                          <div className="text-gray-400 text-[10px] mb-1">Chaves top-level de msg.message:</div>
                          <div className="flex flex-wrap gap-1">
                            {Object.keys(selectedEvent.payload.msg.message).map((k: string) => {
                              const isVO = k.toLowerCase().includes('viewonce');
                              const isEph = k.toLowerCase().includes('ephemeral');
                              return (
                                <span key={k} className={`px-2 py-0.5 rounded text-[10px] font-bold ${isVO ? 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/30' : isEph ? 'bg-orange-500/20 text-orange-300' : 'bg-gray-700 text-gray-300'}`}>
                                  {k}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Collapsible JSON tree */}
                      <div className="text-[11px] leading-5">
                        <JsonNode value={selectedEvent.payload} depth={0} />
                      </div>
                    </div>
                  ) : (
                    <div className="text-gray-500 italic mt-8 text-center">
                      ← Selecione um evento para inspecionar o payload
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
