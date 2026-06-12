'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Download, Eye, AlertCircle, Image as ImageIcon, RotateCw, ChevronLeft, ChevronRight, Play, ZoomIn, ZoomOut } from 'lucide-react';
import api from '@/lib/api';

export interface MediaSlide {
  id: string; // Ex: ID da mensagem correspondente
  url: string;
  mimeType: string;
  mediaType: 'image' | 'video' | 'audio' | 'document';
  filename?: string;
  caption?: string;
  size?: string;
  thumbnail?: string;
}

interface MediaPreviewProps {
  url?: string;
  mimeType?: string;
  filename?: string;
  caption?: string;
  size?: string;
  messageId?: string;
  onClick?: () => void;
  slides?: MediaSlide[];
  initialIndex?: number;
  onClose?: () => void;
}

// Resolução dinâmica de URLs locais e relativas baseadas na conexão ativa do cliente
const getCleanMediaUrl = (url: string) => {
  if (!url) return '';
  
  // Se for absoluto externo (ex: S3, MinIO ou outro provedor público), manter como está
  if (url.startsWith('http') && !url.includes('localhost:4000')) {
    return url;
  }

  try {
    let cleanUrl = url;
    // Extrai o path puro do arquivo (removendo localhost:4000 se houver)
    if (cleanUrl.startsWith('http://localhost:4000')) {
      cleanUrl = cleanUrl.replace('http://localhost:4000', '');
    }

    // Se estiver rodando no navegador do cliente
    if (typeof window !== 'undefined') {
      const apiBase = api.defaults.baseURL || '';
      
      // 1. Se apiBase for absoluta (configurada explicitamente), usar a origin dela
      if (apiBase.startsWith('http')) {
        const origin = apiBase.replace(/\/api$/, '');
        return `${origin}${cleanUrl}`;
      }
      
      // 2. Se apiBase for relativa (/api), usar window.location
      const origin = window.location.origin;
      
      // Caso de desenvolvimento local por IP ou localhost: substitui porta 5000 do Next pela 4000 do Nest
      if (origin.includes(':5000')) {
        return `${origin.replace(':5000', ':4000')}${cleanUrl}`;
      }
      
      // Caso de produção com proxy reverso (Nginx/Docker): a própria origin do Next resolve o proxy de uploads
      return `${origin}${cleanUrl}`;
    }

    // Lado do servidor / Fallback de desenvolvimento padrão
    return `http://localhost:4000${cleanUrl}`;
  } catch (e) {
    return url;
  }
};

export function MediaPreview({ 
  url, 
  mimeType, 
  filename, 
  caption, 
  size, 
  messageId,
  onClick,
  slides,
  initialIndex = 0,
  onClose
}: MediaPreviewProps) {
  // Se slides forem passados, opera no modo modal puro
  const isModalMode = Boolean(slides);
  
  const [isBroken, setIsBroken] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(isModalMode ? true : false);
  const [isZoomed, setIsZoomed] = useState(false);
  const [rotation, setRotation] = useState(0);
  
  // Ref e estados para arrasto de mouse (Drag to Scroll)
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [dragScroll, setDragScroll] = useState({ left: 0, top: 0 });
  
  // Controle de slide ativo
  const [activeSlideIndex, setActiveSlideIndex] = useState<number | null>(
    isModalMode ? initialIndex : null
  );

  // Sincroniza o slide ativo quando o index ou slides mudarem no modo modal puro
  useEffect(() => {
    if (isModalMode && initialIndex !== undefined) {
      handleSlideChange(initialIndex);
    }
  }, [isModalMode, initialIndex]);

  // Lista unificada de slides para navegação
  const activeSlidesList = slides || [];

  // Dados resolvidos dinamicamente baseados no slide atual ou nas props individuais
  const currentSlide = isModalMode && activeSlideIndex !== null ? activeSlidesList[activeSlideIndex] : null;
  const currentUrl = currentSlide ? currentSlide.url : (url || '');
  const currentMimeType = currentSlide ? currentSlide.mimeType : mimeType;
  const currentFilename = currentSlide ? currentSlide.filename : filename;
  const currentCaption = currentSlide ? currentSlide.caption : caption;
  const currentSize = currentSlide ? currentSlide.size : size;

  const resolvedUrl = getCleanMediaUrl(currentUrl);

  // Detecção robusta baseada em MimeType E Extensão do arquivo
  const isImage =
    currentMimeType?.startsWith('image/') ||
    Boolean(currentFilename && /\.(jpg|jpeg|png|gif|webp)$/i.test(currentFilename));

  const isVideo =
    currentSlide?.mediaType === 'video' ||
    currentMimeType?.startsWith('video/') ||
    Boolean(currentFilename && /\.(mp4|mov|avi|mkv|webm)$/i.test(currentFilename));

  // Reset centralizado de estados ao alternar slide
  const handleSlideChange = (newIndex: number) => {
    setActiveSlideIndex(newIndex);
    setIsZoomed(false);
    setRotation(0);
    setIsDragging(false);
  };

  // Preload protegido de slides vizinhos
  useEffect(() => {
    if (!isModalMode || activeSlideIndex === null || activeSlidesList.length <= 1) return;

    // Preload do próximo slide
    const nextIdx = activeSlideIndex + 1;
    if (nextIdx < activeSlidesList.length) {
      const nextSlide = activeSlidesList[nextIdx];
      if (nextSlide && nextSlide.mediaType === 'image' && nextSlide.url) {
        const imgNext = new Image();
        imgNext.src = getCleanMediaUrl(nextSlide.url);
      }
    }

    // Preload do slide anterior
    const prevIdx = activeSlideIndex - 1;
    if (prevIdx >= 0) {
      const prevSlide = activeSlidesList[prevIdx];
      if (prevSlide && prevSlide.mediaType === 'image' && prevSlide.url) {
        const imgPrev = new Image();
        imgPrev.src = getCleanMediaUrl(prevSlide.url);
      }
    }
  }, [isModalMode, activeSlideIndex, activeSlidesList]);

  // Acessibilidade por teclado (Enter e Espaço)
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (isBroken) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleThumbnailClick();
    }
  };

  const handleThumbnailClick = () => {
    if (onClick) {
      onClick();
    } else {
      setIsModalOpen(true);
    }
  };

  // Fechamento limpo com reset de estados
  const handleClose = () => {
    setIsModalOpen(false);
    setIsZoomed(false);
    setRotation(0);
    setIsDragging(false);
    if (onClose) onClose();
  };

  // Navegação linear (não circular)
  const handlePrevSlide = (e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (activeSlideIndex === null || activeSlidesList.length <= 1) return;
    if (activeSlideIndex > 0) {
      handleSlideChange(activeSlideIndex - 1);
    }
  };

  const handleNextSlide = (e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (activeSlideIndex === null || activeSlidesList.length <= 1) return;
    if (activeSlideIndex < activeSlidesList.length - 1) {
      handleSlideChange(activeSlideIndex + 1);
    }
  };

  // Rotação dinâmica (sentido horário)
  const handleRotate = (e: React.MouseEvent) => {
    e.stopPropagation();
    setRotation((prev) => (prev + 90) % 360);
  };

  // Drag to scroll - Handlers de mouse (apenas botão esquerdo)
  const handleMouseDown = (e: React.MouseEvent) => {
    if (!isZoomed || e.button !== 0) return;
    e.preventDefault();
    setIsDragging(true);
    setDragStart({
      x: e.pageX - (containerRef.current?.offsetLeft || 0),
      y: e.pageY - (containerRef.current?.offsetTop || 0)
    });
    setDragScroll({
      left: containerRef.current?.scrollLeft || 0,
      top: containerRef.current?.scrollTop || 0
    });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !containerRef.current || !isZoomed) return;
    e.preventDefault();
    const x = e.pageX - containerRef.current.offsetLeft;
    const y = e.pageY - containerRef.current.offsetTop;
    const walkX = (x - dragStart.x) * 1.5; // Fator de sensibilidade
    const walkY = (y - dragStart.y) * 1.5;
    containerRef.current.scrollLeft = dragScroll.left - walkX;
    containerRef.current.scrollTop = dragScroll.top - walkY;
  };

  const handleMouseUpOrLeave = () => {
    setIsDragging(false);
  };

  // Download programático seguro (cross-origin robusto via Fetch + Blob)
  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      const response = await fetch(resolvedUrl);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = currentFilename || 'imagem.jpg';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      // Fallback em caso de erro de rede ou CORS rígido de produção
      window.open(resolvedUrl, '_blank', 'noopener,noreferrer');
    }
  };

  // Evento de escuta global para teclado (com isolamento de campos focados)
  useEffect(() => {
    if (!isModalOpen) return;
    
    const handleKeyDownGlobal = (e: KeyboardEvent) => {
      // Ignora atalhos de teclado se estiver digitando em campos de texto
      const activeEl = document.activeElement;
      if (
        activeEl && 
        (activeEl.tagName === 'INPUT' || 
         activeEl.tagName === 'TEXTAREA' || 
         activeEl.getAttribute('contenteditable') === 'true')
      ) {
        return;
      }

      if (e.key === 'Escape') {
        handleClose();
      } else if (e.key === 'ArrowLeft') {
        handlePrevSlide();
      } else if (e.key === 'ArrowRight') {
        handleNextSlide();
      }
    };
    
    window.addEventListener('keydown', handleKeyDownGlobal);
    return () => window.removeEventListener('keydown', handleKeyDownGlobal);
  }, [isModalOpen, activeSlideIndex, activeSlidesList]);

  // Se for o Modo Modal Puro (renderiza apenas o Portal)
  if (isModalMode) {
    if (!isModalOpen) return null;
    return createPortal(
      <div
        onClick={handleClose}
        className="fixed inset-0 flex flex-col items-center justify-between py-6 px-4 select-none animate-fade-in"
        style={{
          zIndex: 99999, // Z-index máximo garantindo sobreposição física
          backgroundColor: 'rgba(9, 13, 22, 0.98)',
        }}
      >
        {/* Animação Inline Estrita auto-contida */}
        <style>{`
          @keyframes fadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
          }
          @keyframes zoomIn {
            from { transform: scale(0.97); opacity: 0; }
            to { transform: scale(1); opacity: 1; }
          }
          .animate-fade-in {
            animation: fadeIn 0.15s ease-out forwards;
          }
          .animate-zoom-in {
            animation: zoomIn 0.2s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          }
        `}</style>

        {/* Barra superior de controle */}
        <div 
          className="w-full flex items-center justify-between px-4 z-50 py-2 rounded-xl backdrop-blur-sm max-w-7xl mx-auto shadow-md"
          style={{
            backgroundColor: 'rgba(15, 23, 42, 0.6)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
          }}
        >
          <span className="text-white text-xs font-semibold md:text-sm truncate pr-4 max-w-[60%]">
            {currentFilename || currentCaption || 'Visualizador de Imagem'}
          </span>
          <div className="flex items-center gap-3">
            {isModalMode && activeSlidesList.length > 1 && activeSlideIndex !== null && (
              <span className="text-xs text-slate-300 bg-white/10 px-2.5 py-1 rounded-full mr-2 font-medium">
                {activeSlideIndex + 1} de {activeSlidesList.length}
              </span>
            )}
            
            {/* Botão de Rotacionar */}
            {!isVideo && (
              <button
                onClick={handleRotate}
                title="Rotacionar 90°"
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer hover:rotate-45 duration-200"
              >
                <RotateCw className="h-4 w-4" />
              </button>
            )}
            
            {/* Botão de Zoom */}
            {!isVideo && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsZoomed(!isZoomed);
                }}
                title={isZoomed ? "Reduzir imagem (Zoom Out)" : "Ampliar imagem (Zoom In)"}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer"
              >
                {isZoomed ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
              </button>
            )}
            
            {/* Botão de Download Cross-Origin Seguro */}
            <button
              onClick={handleDownload}
              title="Baixar original"
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4" />
            </button>
            
            {/* Botão de Fechar */}
            <button
              onClick={handleClose}
              title="Fechar"
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer hover:rotate-90 duration-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Contêiner Principal da Imagem com suporte nativo a scroll no Zoom e arrasto */}
        <div 
          onClick={handleClose}
          className="flex-1 w-full h-full flex items-center justify-center overflow-hidden my-4 relative"
        >
          {/* Setas Laterais de Navegação Flutuantes - Lineares (Opção A) */}
          {isModalMode && activeSlidesList.length > 1 && activeSlideIndex !== null && (
            <>
              {activeSlideIndex > 0 && (
                <button
                  onClick={handlePrevSlide}
                  title="Imagem anterior (Seta Esquerda)"
                  className="absolute left-6 top-1/2 -translate-y-1/2 z-50 p-3.5 rounded-full text-white bg-slate-900/60 border border-white/5 backdrop-blur-sm shadow-xl transition-all hover:bg-slate-900/90 hover:scale-110 active:scale-95 group cursor-pointer focus:outline-none"
                >
                  <ChevronLeft className="h-6 w-6 transition-transform group-hover:-translate-x-0.5" />
                </button>
              )}
              {activeSlideIndex < activeSlidesList.length - 1 && (
                <button
                  onClick={handleNextSlide}
                  title="Próxima imagem (Seta Direita)"
                  className="absolute right-6 top-1/2 -translate-y-1/2 z-50 p-3.5 rounded-full text-white bg-slate-900/60 border border-white/5 backdrop-blur-sm shadow-xl transition-all hover:bg-slate-900/90 hover:scale-110 active:scale-95 group cursor-pointer focus:outline-none"
                >
                  <ChevronRight className="h-6 w-6 transition-transform group-hover:translate-x-0.5" />
                </button>
              )}
            </>
          )}

          <div 
            ref={containerRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUpOrLeave}
            onMouseLeave={handleMouseUpOrLeave}
            className="overflow-auto max-w-[95vw] max-h-[78vh] rounded-2xl shadow-2xl flex items-center justify-center p-2 bg-slate-900/10 animate-zoom-in"
            style={{
              cursor: isVideo ? 'default' : (isZoomed ? (isDragging ? 'grabbing' : 'grab') : 'zoom-in'),
              userSelect: 'auto',
            }}
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.stopPropagation()}
          >
            {isVideo ? (
              <video
                src={resolvedUrl}
                controls
                autoPlay
                preload="auto"
                className="max-h-[70vh] max-w-[90vw] object-contain rounded-lg shadow-inner focus:outline-none"
                onClick={(e) => e.stopPropagation()}
                onContextMenu={(e) => e.stopPropagation()}
              />
            ) : (
              <img
                src={resolvedUrl}
                alt={currentCaption || currentFilename || 'Imagem original'}
                onClick={(e) => {
                  e.stopPropagation();
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setIsZoomed(!isZoomed);
                }}
                onContextMenu={(e) => e.stopPropagation()}
                style={{
                  transform: `rotate(${rotation}deg)`,
                  transition: 'transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), width 0.3s ease, max-width 0.3s ease, aspect-ratio 0.3s ease',
                  transformOrigin: 'center center',
                  pointerEvents: isDragging ? 'none' : 'auto',
                  userSelect: 'auto',
                  aspectRatio: (!isZoomed && rotation % 180 !== 0) ? '1 / 1' : undefined,
                  objectFit: (!isZoomed && rotation % 180 !== 0) ? 'contain' : undefined,
                }}
                className={`${
                  isZoomed
                    ? 'max-w-none max-h-none w-[180vw] sm:w-[150vw] md:w-[120vw]'
                    : 'max-h-[70vh] max-w-[90vw] object-contain'
                } rounded-lg select-auto shadow-inner`}
              />
            )}
          </div>
        </div>

        {/* Barra Inferior com Miniaturas dos Slides (Carrossel) */}
        {isModalMode && activeSlidesList.length > 1 && activeSlideIndex !== null && (
          <div 
            className="w-full flex items-center justify-center gap-2 px-4 py-2 z-50 overflow-x-auto max-w-2xl mx-auto scrollbar-none mb-2"
            onClick={(e) => e.stopPropagation()} // impede fechar modal ao clicar nas miniaturas
          >
            <style>{`
              .scrollbar-none::-webkit-scrollbar {
                display: none;
              }
              .scrollbar-none {
                -ms-overflow-style: none;
                scrollbar-width: none;
              }
            `}</style>
            {activeSlidesList.map((slide, idx) => {
              const isActive = idx === activeSlideIndex;
              const slideResolvedUrl = getCleanMediaUrl(slide.url);
              return (
                <button
                  key={slide.id || idx}
                  onClick={() => handleSlideChange(idx)}
                  className={`relative flex-shrink-0 w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden border-2 transition-all duration-200 focus:outline-none cursor-pointer ${
                    isActive 
                      ? 'border-emerald-500 scale-110 shadow-lg opacity-100 ring-2 ring-emerald-500/30' 
                      : 'border-white/10 opacity-50 hover:opacity-90 hover:scale-105'
                  }`}
                >
                  {slide.mediaType === 'video' ? (
                    slide.thumbnail ? (
                      <div className="relative w-full h-full">
                        <img 
                          src={getCleanMediaUrl(slide.thumbnail)} 
                          className="w-full h-full object-cover select-none" 
                          alt="" 
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-white">
                          <Play className="h-4 w-4 fill-white" />
                        </div>
                      </div>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-800 text-slate-350">
                        <Play className="h-5 w-5 fill-slate-350" />
                      </div>
                    )
                  ) : (
                    <img 
                      src={slideResolvedUrl} 
                      className="w-full h-full object-cover select-none" 
                      alt="" 
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Rodapé informativo discreto */}
        <div className="text-[11px] text-slate-400 font-medium z-10 drop-shadow">
          {isVideo 
            ? 'Reproduzindo vídeo' 
            : (isZoomed ? 'Clique e arraste para navegar • Clique para reduzir' : 'Clique na imagem para ampliar')
          }
          {!isVideo && ' • Rotação ativa'}
        </div>
      </div>,
      document.body
    );
  }

  // Se a mídia estiver quebrada/expirada, renderiza um fallback elegante
  if (isBroken) {
    return (
      <div className="flex flex-col gap-1 max-w-[280px] w-full">
        <div 
          className="rounded-xl border border-rose-200/60 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 p-4 flex flex-col items-center justify-center text-center gap-2"
          role="img"
          aria-label="Imagem indisponível"
        >
          <AlertCircle className="h-8 w-8 text-rose-500/80 dark:text-rose-400/80" />
          <span className="text-[13px] font-semibold text-rose-700 dark:text-rose-300">
            Imagem indisponível
          </span>
          <span className="text-[11px] text-slate-400 dark:text-slate-500 break-all truncate max-w-full">
            {currentFilename || 'Arquivo de mídia'} {currentSize ? `(${currentSize})` : ''}
          </span>
        </div>
      </div>
    );
  }

  // Se não for imagem (fallback geral de documento/arquivo)
  if (!isImage) {
    return (
      <div className="flex flex-col gap-1 max-w-[280px] w-full">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/60 p-4 flex flex-col items-center justify-center text-center gap-2">
          <ImageIcon className="h-8 w-8 text-slate-400 dark:text-slate-600" />
          <span className="text-[13px] font-medium text-slate-700 dark:text-slate-300 break-all">
            {currentFilename || 'Arquivo de Mídia'}
          </span>
          <a
            href={resolvedUrl}
            download={currentFilename || 'arquivo'}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1.5 mt-1"
          >
            <Download className="h-3 w-3" /> Baixar original {currentSize ? `(${currentSize})` : ''}
          </a>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-1.5 max-w-[280px] w-full select-none">
        {/* Card de Pré-visualização do Thumbnail */}
        <div
          role="button"
          tabIndex={0}
          onClick={handleThumbnailClick}
          onKeyDown={handleKeyDown}
          aria-label={`Ver imagem: ${currentFilename || 'Mídia'}`}
          className="rounded-2xl border border-slate-200/50 dark:border-slate-800/80 bg-slate-100 dark:bg-slate-900/50 overflow-hidden shadow-sm relative group cursor-zoom-in transition-all duration-300 hover:shadow-md hover:scale-[1.02] active:scale-[0.99]"
        >
          <div className="absolute inset-0 bg-slate-950/0 hover:bg-slate-950/20 transition-all duration-200 flex items-center justify-center z-10">
            <div className="h-9 w-9 rounded-full bg-slate-950/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 shadow-lg scale-90 group-hover:scale-100 transform duration-200">
              <Eye className="h-4 w-4" />
            </div>
          </div>

          <img
            src={resolvedUrl}
            alt={currentCaption || currentFilename || 'Imagem'}
            loading="lazy"
            decoding="async"
            onError={() => setIsBroken(true)}
            className="w-full h-auto block max-h-[220px] object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        </div>

        {(() => {
          const isDefaultLabel = currentCaption && /^\[(Imagem|Image|Vídeo|Video|VÃ­deo|VÃ­deo|Áudio|Audio|Ã udio|Documento|Arquivo)\]$/i.test(currentCaption.trim());
          const cleanCaption = isDefaultLabel ? '' : currentCaption;
          if (!cleanCaption) return null;
          return (
            <span className="text-[13px] leading-relaxed text-slate-700 dark:text-slate-300 break-words whitespace-pre-wrap mt-0.5 select-text">
              {cleanCaption}
            </span>
          );
        })()}
      </div>

      {/* Modal Local (Fallback quando isModalMode é false) */}
      {isModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          onClick={handleClose}
          className="fixed inset-0 flex flex-col items-center justify-between py-6 px-4 select-none animate-fade-in"
          style={{
            zIndex: 99999,
            backgroundColor: 'rgba(9, 13, 22, 0.98)',
          }}
        >
          {/* Animação Inline Estrita auto-contida */}
          <style>{`
            @keyframes fadeIn {
              from { opacity: 0; }
              to { opacity: 1; }
            }
            @keyframes zoomIn {
              from { transform: scale(0.97); opacity: 0; }
              to { transform: scale(1); opacity: 1; }
            }
            .animate-fade-in {
              animation: fadeIn 0.15s ease-out forwards;
            }
            .animate-zoom-in {
              animation: zoomIn 0.2s cubic-bezier(0.16, 1, 0.3, 1) forwards;
            }
          `}</style>

          {/* Barra superior de controle */}
          <div 
            className="w-full flex items-center justify-between px-4 z-50 py-2 rounded-xl backdrop-blur-sm max-w-7xl mx-auto shadow-md"
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.6)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <span className="text-white text-xs font-semibold md:text-sm truncate pr-4 max-w-[60%]">
              {currentFilename || currentCaption || 'Visualizador de Imagem'}
            </span>
            <div className="flex items-center gap-3">
              {/* Botão de Rotacionar */}
              {!isVideo && (
                <button
                  onClick={handleRotate}
                  title="Rotacionar 90°"
                  className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer hover:rotate-45 duration-200"
                >
                  <RotateCw className="h-4 w-4" />
                </button>
              )}
              
              {/* Botão de Zoom */}
              {!isVideo && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsZoomed(!isZoomed);
                  }}
                  title={isZoomed ? "Reduzir imagem (Zoom Out)" : "Ampliar imagem (Zoom In)"}
                  className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer"
                >
                  {isZoomed ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
                </button>
              )}
              
              {/* Botão de Download Cross-Origin Seguro */}
              <button
                onClick={handleDownload}
                title="Baixar original"
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <Download className="h-4 w-4" />
              </button>
              
              {/* Botão de Fechar */}
              <button
                onClick={handleClose}
                title="Fechar"
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer hover:rotate-90 duration-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Contêiner Principal da Imagem */}
          <div 
            onClick={handleClose}
            className="flex-1 w-full h-full flex items-center justify-center overflow-hidden my-4"
          >
            <div 
              ref={containerRef}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUpOrLeave}
              onMouseLeave={handleMouseUpOrLeave}
              className="overflow-auto max-w-[95vw] max-h-[78vh] rounded-2xl shadow-2xl flex items-center justify-center p-2 bg-slate-900/10 animate-zoom-in"
              style={{
                cursor: isVideo ? 'default' : (isZoomed ? (isDragging ? 'grabbing' : 'grab') : 'zoom-in'),
                userSelect: 'auto',
              }}
              onClick={(e) => e.stopPropagation()}
              onContextMenu={(e) => e.stopPropagation()}
            >
              {isVideo ? (
                <video
                  src={resolvedUrl}
                  controls
                  autoPlay
                  preload="auto"
                  className="max-h-[70vh] max-w-[90vw] object-contain rounded-lg shadow-inner focus:outline-none"
                  onClick={(e) => e.stopPropagation()}
                  onContextMenu={(e) => e.stopPropagation()}
                />
              ) : (
                <img
                  src={resolvedUrl}
                  alt={currentCaption || currentFilename || 'Imagem original'}
                  onClick={(e) => {
                    e.stopPropagation();
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setIsZoomed(!isZoomed);
                  }}
                  onContextMenu={(e) => e.stopPropagation()}
                  style={{
                    transform: `rotate(${rotation}deg)`,
                    transition: 'transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), width 0.3s ease, max-width 0.3s ease, aspect-ratio 0.3s ease',
                    transformOrigin: 'center center',
                    pointerEvents: isDragging ? 'none' : 'auto',
                    userSelect: 'auto',
                    aspectRatio: (!isZoomed && rotation % 180 !== 0) ? '1 / 1' : undefined,
                    objectFit: (!isZoomed && rotation % 180 !== 0) ? 'contain' : undefined,
                  }}
                  className={`${
                    isZoomed
                      ? 'max-w-none max-h-none w-[180vw] sm:w-[150vw] md:w-[120vw]'
                      : 'max-h-[70vh] max-w-[90vw] object-contain'
                  } rounded-lg select-auto shadow-inner`}
                />
              )}
            </div>
          </div>

          {/* Rodapé informativo discreto */}
          <div className="text-[11px] text-slate-400 font-medium z-10 drop-shadow">
            {isVideo 
              ? 'Reproduzindo vídeo' 
              : (isZoomed ? 'Clique e arraste para navegar • Clique para reduzir' : 'Clique na imagem para ampliar')
            }
            {!isVideo && ' • Rotação ativa'}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

