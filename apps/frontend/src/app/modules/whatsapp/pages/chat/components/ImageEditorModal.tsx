'use client';

import React, { useRef, useState, useCallback, useEffect } from 'react';
import { X, Check, Undo2, Redo2, Trash2, FileText, Mic } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface AttachmentItem {
  id: string;
  file: File;
  previewUrl: string;
  caption: string;
  type: 'image' | 'video' | 'audio' | 'document';
}

interface ImageEditorProps {
  files: File[];
  onConfirm: (attachments: AttachmentItem[]) => Promise<void>;
  onCancel: () => void;
}

const PlusIcon = ({ className }: { className?: string }) => <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className || "h-6 w-6"}><path d="M5 12h14"/><path d="M12 5v14"/></svg>;
const CropIcon = ({ className }: { className?: string }) => <svg className={className || "h-4 w-4"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 2v6H2M18 22v-6h4M2 18h6v4M22 6h-6V2"/></svg>;
const DrawIcon = ({ className }: { className?: string }) => <svg className={className || "h-4 w-4"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>;
const TextIcon = ({ className }: { className?: string }) => <svg className={className || "h-4 w-4"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7V4h16v3M9 20h6M12 4v16"/></svg>;
const AdjustIcon = ({ className }: { className?: string }) => <svg className={className || "h-4 w-4"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>;
const RotateLeftIcon = ({ className }: { className?: string }) => <svg className={className || "h-4 w-4"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2.5 2v6h6M2.5 8a10 10 0 1 1 2.93 7.07"/></svg>;
const RotateRightIcon = ({ className }: { className?: string }) => <svg className={className || "h-4 w-4"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21.5 2v6h-6M21.5 8a10 10 0 1 0-2.93 7.07"/></svg>;
const EmptyIcon = ({ className }: { className?: string }) => <svg className={className || "h-16 w-16"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>;

type Tool = 'none' | 'draw' | 'text' | 'crop' | 'adjust';

export function ImageEditorModal({ files, onConfirm, onCancel }: ImageEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const [tool, setTool] = useState<Tool>('none');
  const [brushSize, setBrushSize] = useState(4);
  const [brushColor, setBrushColor] = useState('#ff0000');
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [textStr, setTextStr] = useState('');
  const [textSize, setTextSize] = useState(28);
  const [textColor, setTextColor] = useState('#ffffff');
  const [cropStart, setCropStart] = useState<{ x: number; y: number } | null>(null);
  const [cropEnd, setCropEnd] = useState<{ x: number; y: number } | null>(null);
  const [history, setHistory] = useState<ImageData[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const drawingRef = useRef(false);
  const lastRef = useRef({ x: 0, y: 0 });
  const imgRef = useRef<HTMLImageElement | null>(null);
  const baseDataRef = useRef<ImageData | null>(null);

  const activeAttachment = attachments.find(a => a.id === activeId);

  const getFileType = (file: File): AttachmentItem['type'] => {
    if (file.type.startsWith('image/')) return 'image';
    if (file.type.startsWith('video/')) return 'video';
    if (file.type.startsWith('audio/')) return 'audio';
    return 'document';
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  useEffect(() => {
    const items: AttachmentItem[] = Array.from(files).map((f, idx) => ({
      id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 8)}`,
      file: f,
      previewUrl: URL.createObjectURL(f),
      caption: '',
      type: getFileType(f),
    }));
    setAttachments(items);
    if (items.length > 0) setActiveId(items[0].id);
    return () => {
      items.forEach(i => URL.revokeObjectURL(i.previewUrl));
    };
  }, [files]);

  const loadImageToCanvas = useCallback((file: File) => {
    const img = new window.Image();
    img.onload = () => {
      imgRef.current = img;
      const canvas = canvasRef.current;
      const wrap = wrapRef.current;
      if (!canvas || !wrap) return;
      const wW = wrap.clientWidth - 40;
      const wH = wrap.clientHeight - 40;
      const s = Math.min(wW / img.width, wH / img.height, 1);
      const cw = Math.round(img.width * s);
      const ch = Math.round(img.height * s);
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, cw, ch);
      const data = ctx.getImageData(0, 0, cw, ch);
      baseDataRef.current = data;
      setHistory([data]);
      setHistoryIndex(0);
    };
    img.src = URL.createObjectURL(file);
  }, []);

  useEffect(() => {
    const active = attachments.find(a => a.id === activeId);
    if (!active || active.type !== 'image') return;
    setTool('none');
    setCropStart(null);
    setCropEnd(null);
    setRotation(0);
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    loadImageToCanvas(active.file);
  }, [activeId, attachments, loadImageToCanvas]);

  const applyFiltersToContext = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const b = brightness / 100;
    const c = contrast / 100;
    const s = saturation / 100;
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i], g = d[i + 1], bl = d[i + 2];
      const gray = 0.299 * r + 0.587 * g + 0.114 * bl;
      r = gray + (r - gray) * s;
      g = gray + (g - gray) * s;
      bl = gray + (bl - gray) * s;
      r = Math.min(255, Math.max(0, ((r - 128) * c) + 128 * b));
      g = Math.min(255, Math.max(0, ((g - 128) * c) + 128 * b));
      bl = Math.min(255, Math.max(0, ((bl - 128) * c) + 128 * b));
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = bl;
    }
    ctx.putImageData(imgData, 0, 0);
  }, [brightness, contrast, saturation]);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const cw = canvas.width;
    const ch = canvas.height;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    const rotW = Math.abs(Math.cos((rotation * Math.PI) / 180)) * cw + Math.abs(Math.sin((rotation * Math.PI) / 180)) * ch;
    const rotH = Math.abs(Math.cos((rotation * Math.PI) / 180)) * ch + Math.abs(Math.sin((rotation * Math.PI) / 180)) * cw;
    ctx.drawImage(img, -rotW / 2, -rotH / 2, rotW, rotH);
    ctx.restore();
    if (historyIndex > 0 && history[historyIndex]) {
      ctx.putImageData(history[historyIndex], 0, 0);
    }
    applyFiltersToContext(ctx, cw, ch);
  }, [rotation, history, historyIndex, applyFiltersToContext]);

  useEffect(() => {
    if (activeAttachment?.type === 'image') redraw();
  }, [activeAttachment, rotation, brightness, contrast, saturation, redraw]);

  const getCanvasCoords = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const cx = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const cy = 'touches' in e ? e.touches[0].clientY : e.clientY;
    return { x: (cx - rect.left) * scaleX, y: (cy - rect.top) * scaleY };
  }, []);

  const onPointerDown = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    if (!activeAttachment || activeAttachment.type !== 'image') return;
    e.preventDefault();
    const p = getCanvasCoords(e);
    if (tool === 'draw') {
      drawingRef.current = true;
      lastRef.current = p;
    } else if (tool === 'text') {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      ctx.font = `bold ${textSize}px Arial`;
      ctx.fillStyle = textColor;
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.strokeText(textStr, p.x, p.y);
      ctx.fillText(textStr, p.x, p.y);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      baseDataRef.current = data;
      setHistory(h => [...h, data]);
      setTextStr('');
    } else if (tool === 'crop') {
      setCropStart(p);
      setCropEnd(p);
    }
  }, [tool, activeAttachment, getCanvasCoords, textSize, textColor, textStr]);

  const onPointerMove = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    if (!activeAttachment || activeAttachment.type !== 'image') return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const p = getCanvasCoords(e);
    if (tool === 'draw' && drawingRef.current) {
      ctx.beginPath();
      ctx.moveTo(lastRef.current.x, lastRef.current.y);
      ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = brushColor;
      ctx.lineWidth = brushSize;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      lastRef.current = p;
    } else if (tool === 'crop' && cropStart) {
      setCropEnd(p);
    }
  }, [tool, brushColor, brushSize, cropStart, activeAttachment, getCanvasCoords]);

  const onPointerUp = useCallback(() => {
    if (tool === 'draw' && drawingRef.current) {
      drawingRef.current = false;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        baseDataRef.current = data;
        setHistory(h => [...h, data]);
      }
    }
  }, [tool]);

  const exportCanvasAsBlob = (): Promise<Blob> => {
    return new Promise((resolve) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        resolve(new Blob());
      } else {
        canvas.toBlob(blob => resolve(blob || new Blob()), 'image/png');
      }
    });
  };

  const applyCrop = useCallback(async () => {
    if (!cropStart || !cropEnd) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const x1 = Math.min(cropStart.x, cropEnd.x);
    const y1 = Math.min(cropStart.y, cropEnd.y);
    const x2 = Math.max(cropStart.x, cropEnd.x);
    const y2 = Math.max(cropStart.y, cropEnd.y);
    if (x2 - x1 < 5 || y2 - y1 < 5) return;
    const data = ctx.getImageData(x1, y1, x2 - x1, y2 - y1);
    canvas.width = x2 - x1;
    canvas.height = y2 - y1;
    ctx.putImageData(data, 0, 0);
    
    // CORREÇÃO: Exportar o canvas como blob
    const editedBlob = await exportCanvasAsBlob();
    const newFile = new File([editedBlob], activeAttachment?.file.name || 'imagem.png', { type: 'image/png' });
    setAttachments(prev => prev.map(a => a.id === activeId ? { ...a, file: newFile } : a))
    setHistory([ctx.getImageData(0, 0, canvas.width, canvas.height)]);
    setHistoryIndex(0);
    baseDataRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setCropStart(null);
    setCropEnd(null);
    setTool('none');
  }, [cropStart, cropEnd, activeId, activeAttachment]);

  const updateCaption = (id: string, caption: string) => {
    setAttachments(prev => prev.map(a => a.id === id ? { ...a, caption } : a));
  };

  const addMoreFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const newItems: AttachmentItem[] = files.map((f, idx) => ({
      id: `${Date.now()}-${idx}`,
      file: f,
      previewUrl: URL.createObjectURL(f),
      caption: '',
      type: getFileType(f),
    }));
    setAttachments(prev => {
      const next = [...prev, ...newItems];
      if (!activeId && next.length) setActiveId(next[0].id);
      return next;
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAttachment = (id: string) => {
    setAttachments(prev => {
      const target = prev.find(a => a.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter(a => a.id !== id);
      if (activeId === id) setActiveId(next.length ? next[0].id : null);
      return next;
    });
  };

  const handleConfirm = useCallback(async () => {
    if (!attachments.length) return;
    setSending(true);
    try {
      // Se há uma imagem ativa no canvas, exportá-la antes de confirmar
      if (activeAttachment?.type === 'image' && canvasRef.current) {
        const editedBlob = await exportCanvasAsBlob();
        const editedFile = new File([editedBlob], activeAttachment.file.name, { type: 'image/png' });
        const updatedAttachments = attachments.map(a => 
          a.id === activeId ? { ...a, file: editedFile } : a
        );
        await onConfirm(updatedAttachments);
      } else {
        await onConfirm(attachments);
      }
      
      
    } finally {
      setSending(false);
    }
  }, [attachments, onConfirm, activeId, activeAttachment])

  const handleCancel = useCallback(() => {
    attachments.forEach(a => URL.revokeObjectURL(a.previewUrl));
    onCancel();
  }, [attachments, onCancel]);

  return (
    <div className="fixed inset-0 z-[100] bg-black/95 flex flex-col" onMouseDown={e => e.stopPropagation()}>
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-700/50 bg-slate-900/60 backdrop-blur-md">
        <h3 className="text-white font-semibold text-sm">Enviar Mídias ({attachments.length})</h3>
        <div className="flex items-center gap-0.5">
          <Button variant="ghost" size="icon" onClick={handleCancel} className="text-slate-300 hover:text-white h-8 w-8">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1 flex items-center justify-center overflow-hidden bg-[#0f0f0f] relative" ref={wrapRef}>
{!activeAttachment ? (
            <div className="text-center text-slate-500 py-20">
              <EmptyIcon className="mx-auto mb-3 opacity-30" />
              <p>Nenhum arquivo selecionado</p>
            </div>
          ) : activeAttachment.type === 'image' ? (
            <canvas
              ref={canvasRef}
              onMouseDown={onPointerDown}
              onMouseMove={onPointerMove}
              onMouseUp={onPointerUp}
              onMouseLeave={onPointerUp}
              onTouchStart={onPointerDown}
              onTouchMove={onPointerMove}
              onTouchEnd={onPointerUp}
              className={`max-w-full max-h-full select-none ${tool === 'draw' || tool === 'crop' ? 'cursor-crosshair' : 'cursor-default'}`}
            />
          ) : activeAttachment.type === 'video' ? (
            <video src={activeAttachment.previewUrl} controls className="max-w-full max-h-[50vh] rounded-lg shadow-2xl" />
          ) : activeAttachment.type === 'audio' ? (
            <div className="flex flex-col items-center gap-4">
              <div className="p-6 rounded-full bg-slate-800 text-emerald-400">
                <Mic className="h-16 w-16" />
              </div>
              <audio src={activeAttachment.previewUrl} controls className="w-80" />
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 p-8 bg-slate-800/50 rounded-2xl border border-slate-700">
              <FileText className="h-20 w-20 text-slate-400" />
              <span className="text-sm text-slate-200 font-medium">{activeAttachment.file.name}</span>
              <span className="text-xs text-slate-400">{formatSize(activeAttachment.file.size)}</span>
            </div>
          )}
        </div>

        <div className="hidden md:flex w-16 bg-slate-900 border-l border-slate-700/50 flex-col items-center py-3 gap-1 z-10">
          <SideBtn icon={<EmptyIcon />} label="Ver" active={tool === 'none'} onClick={() => setTool('none')} />
          <SideBtn icon={<CropIcon />} label="Recortar" active={tool === 'crop'} onClick={() => { setTool('crop'); setCropStart(null); setCropEnd(null); }} />
          <SideBtn icon={<DrawIcon />} label="Desenhar" active={tool === 'draw'} onClick={() => setTool('draw')} />
          <SideBtn icon={<TextIcon />} label="Texto" active={tool === 'text'} onClick={() => setTool('text')} />
          <SideBtn icon={<AdjustIcon />} label="Ajustes" active={tool === 'adjust'} onClick={() => setTool('adjust')} />
          <div className="flex-1" />
          <SideBtn icon={<RotateLeftIcon />} label="-90" onClick={() => setRotation(r => (r - 90 + 360) % 360)} />
          <SideBtn icon={<RotateRightIcon />} label="+90" onClick={() => setRotation(r => (r + 90) % 360)} />
          <SideBtn icon={<Trash2 className="h-4 w-4" />} label="Limpar" onClick={() => { setTool('none'); setCropStart(null); setCropEnd(null); }} />
        </div>

        <div className="absolute right-2 top-2 md:relative md:right-auto md:top-auto w-64 md:w-72 bg-slate-900 border border-slate-700/60 rounded-xl shadow-2xl z-20 max-h-[75vh] flex flex-col overflow-hidden">
          <div className="p-3 space-y-3 max-h-[75vh] overflow-y-auto custom-scrollbar">
            {activeAttachment?.type === 'image' && (
              <>
                {tool === 'crop' && (
                  <div className="space-y-2">
                    <Button onClick={applyCrop} disabled={!cropStart || !cropEnd} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-8">Aplicar Recorte</Button>
                    <p className="text-[10px] text-slate-400">Arraste para selecionar</p>
                  </div>
                )}
                {tool === 'draw' && (
                  <div className="space-y-2">
                    <label className="text-[10px] text-slate-300">Pincel: {brushSize}px</label>
                    <input type="range" min={1} max={30} value={brushSize} onChange={e => setBrushSize(Number(e.target.value))} className="w-full h-2" />
                    <div className="flex flex-wrap gap-1.5">
                      {['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff', '#ffffff', '#000000'].map(c => (
                        <button key={c} onClick={() => setBrushColor(c)} className={`w-6 h-6 rounded-full border ${brushColor === c ? 'border-white scale-110' : 'border-transparent'}`} style={{ backgroundColor: c }} />
                      ))}
                    </div>
                    <input type="color" value={brushColor} onChange={e => setBrushColor(e.target.value)} className="w-full h-8 rounded cursor-pointer" />
                  </div>
                )}
                {tool === 'text' && (
                  <div className="space-y-2">
                    <input type="text" value={textStr} onChange={e => setTextStr(e.target.value)} placeholder="Texto..." className="w-full px-2 py-1.5 bg-slate-800 border border-slate-700 rounded text-white text-xs" onKeyDown={e => e.key === 'Enter' && (() => {})} />
                    <div>
                      <label className="text-[10px] text-slate-300">Tamanho: {textSize}px</label>
                      <input type="range" min={8} max={80} value={textSize} onChange={e => setTextSize(Number(e.target.value))} className="w-full h-2" />
                    </div>
                    <input type="color" value={textColor} onChange={e => setTextColor(e.target.value)} className="w-full h-8 rounded cursor-pointer" />
                    <p className="text-[10px] text-slate-400">Clique na imagem para posicionar</p>
                  </div>
                )}
                {tool === 'adjust' && (
                  <div className="space-y-3">
                    <AdjustSlider label="Brilho" value={brightness} onChange={setBrightness} />
                    <AdjustSlider label="Contraste" value={contrast} onChange={setContrast} />
                    <AdjustSlider label="Saturação" value={saturation} onChange={setSaturation} />
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => setRotation(r => (r - 90 + 360) % 360)} className="flex-1 border-slate-700 text-slate-300 text-[10px]">-90°</Button>
                      <Button size="sm" variant="outline" onClick={() => setRotation(r => (r + 90) % 360)} className="flex-1 border-slate-700 text-slate-300 text-[10px]">+90°</Button>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => { setBrightness(100); setContrast(100); setSaturation(100); setRotation(0); }} className="w-full border-slate-700 text-slate-300 text-[10px]">Resetar</Button>
                  </div>
                )}
                {tool === 'none' && (
                  <p className="text-[11px] text-slate-400 text-center py-4">Selecione uma ferramenta para editar.</p>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <div className="border-t border-slate-700/50 bg-slate-900/60 backdrop-blur-md">
        {activeAttachment && (
          <div className="px-3 py-2">
            <input
              type="text"
              value={activeAttachment.caption}
              onChange={e => updateCaption(activeAttachment.id, e.target.value)}
              placeholder="Adicionar legenda..."
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-sm focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>
        )}
        <div className="flex items-center gap-2 px-3 py-2 overflow-x-auto">
          {attachments.map(a => (
            <div
              key={a.id}
              onClick={() => setActiveId(a.id)}
              className={`relative flex-shrink-0 w-16 h-16 rounded-lg overflow-hidden cursor-pointer border-2 transition-all ${a.id === activeId ? 'border-emerald-500 ring-2 ring-emerald-500/30' : 'border-slate-700 hover:border-slate-500'}`}
            >
              {a.type === 'image' || a.type === 'video' ? (
                <img src={a.previewUrl} alt="" className="w-full h-full object-cover" />
              ) : a.type === 'audio' ? (
                <div className="w-full h-full bg-slate-800 flex items-center justify-center">
                  <Mic className="h-6 w-6 text-emerald-400" />
                </div>
              ) : (
                <div className="w-full h-full bg-slate-800 flex flex-col items-center justify-center">
                  <FileText className="h-5 w-5 text-slate-400" />
                  <span className="text-[8px] text-slate-400 truncate w-full px-1">DOC</span>
                </div>
              )}
              <button
                onClick={(e) => { e.stopPropagation(); removeAttachment(a.id); }}
                className="absolute -top-1 -right-1 bg-rose-500 text-white rounded-full p-0.5 shadow"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex-shrink-0 w-16 h-16 rounded-lg border-2 border-dashed border-slate-700 hover:border-emerald-500 flex items-center justify-center text-slate-500 hover:text-emerald-400 transition-colors"
          >
            <PlusIcon className="h-6 w-6" />
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="*/*"
          onChange={addMoreFiles}
          className="hidden"
        />
        <div className="flex items-center justify-between px-3 py-2 border-t border-slate-700/50">
          <span className="text-[10px] text-slate-400">{attachments.length} arquivo(s)</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={handleCancel} className="border-slate-700 text-slate-300 text-xs h-8">Cancelar</Button>
            <Button onClick={handleConfirm} disabled={!attachments.length || sending} className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-8">
              {sending ? 'Enviando...' : 'Enviar'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SideBtn({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} title={label} className={`p-2 rounded-lg transition-all duration-200 flex flex-col items-center gap-1 w-full ${active ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/30' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}>
      {icon}<span className="text-[7px] leading-none">{label}</span>
    </button>
  );
}

function AdjustSlider({ label, value, onChange, min = 0, max = 200 }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  return (
    <div>
      <div className="flex justify-between"><label className="text-[10px] text-slate-300">{label}</label><span className="text-[10px] text-slate-300">{value}%</span></div>
      <input type="range" min={min} max={max} step={1} value={value} onChange={e => onChange(Number(e.target.value))} className="w-full h-2 mt-1" />
    </div>
  );
}

export default ImageEditorModal;
