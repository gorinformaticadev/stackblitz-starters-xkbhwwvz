import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import { FileText, Download, ExternalLink, X, Loader2, Printer } from 'lucide-react';

interface PdfMessagePayload {
  fileName: string;
  size?: string;
  thumbnail?: string;
  url: string;
}

const parsePdfPages = (arrayBuffer: ArrayBuffer): number => {
  try {
    const bytes = new Uint8Array(arrayBuffer);
    const decoder = new TextDecoder('utf-8');
    
    // Leitura do cabeçalho e rodapé do PDF (primeiros 150kb e últimos 100kb)
    const headerChunk = decoder.decode(bytes.slice(0, Math.min(bytes.length, 150000)));
    const footerChunk = bytes.length > 150000 
      ? decoder.decode(bytes.slice(bytes.length - 100000)) 
      : '';
    
    const text = headerChunk + footerChunk;
    
    // Encontrar contagem de páginas (/Count X)
    const countRegex = /\/Count\s+(\d+)/g;
    let match;
    let maxPages = 1;
    
    while ((match = countRegex.exec(text)) !== null) {
      const countVal = parseInt(match[1], 10);
      if (countVal > maxPages && countVal < 10000) { 
        maxPages = countVal;
      }
    }
    return maxPages;
  } catch (err) {
    console.error('Erro ao processar páginas do PDF:', err);
    return 1;
  }
};

export default function PdfMessage({ payload }: { payload: PdfMessagePayload }) {
  const { fileName, size, thumbnail, url } = payload;
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [iframeLoading, setIframeLoading] = useState(true);
  const [localBlobUrl, setLocalBlobUrl] = useState<string | null>(null);
  const [pagesCount, setPagesCount] = useState<number | null>(null);
  const [errorFetching, setErrorFetching] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Fetch the PDF to bypass CSP frame restriction and parse page count
  useEffect(() => {
    if (isPreviewOpen && url) {
      setIframeLoading(true);
      setErrorFetching(false);
      
      fetch(url)
        .then(async (response) => {
          if (!response.ok) throw new Error('Falha ao baixar arquivo');
          const blob = await response.blob();
          
          // Parse pages
          try {
            const buffer = await blob.arrayBuffer();
            const pages = parsePdfPages(buffer);
            setPagesCount(pages);
          } catch (e) {
            console.error('Erro ao ler metadados do PDF:', e);
          }

          // Create local URL
          const localUrl = URL.createObjectURL(blob);
          setLocalBlobUrl(localUrl);
          setIframeLoading(false);
        })
        .catch((err) => {
          console.error('Erro ao ler PDF via Blob local (CORS/Rede), fallback ativo:', err);
          setErrorFetching(true);
          setIframeLoading(false);
          setLocalBlobUrl(url); // Fallback para a URL direta se o fetch der erro
        });
    }

    return () => {
      // Revoga o blob para liberar memória quando fechar
      if (localBlobUrl && localBlobUrl.startsWith('blob:')) {
        URL.revokeObjectURL(localBlobUrl);
      }
    };
  }, [isPreviewOpen, url]);

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    const link = document.createElement('a');
    link.href = localBlobUrl || url;
    link.download = fileName || 'documento.pdf';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleOpenExternal = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.open(url, '_blank');
  };

  const handlePrint = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (iframeRef.current) {
      try {
        iframeRef.current.contentWindow?.focus();
        iframeRef.current.contentWindow?.print();
      } catch (err) {
        console.error('Erro ao tentar chamar impressora no iframe:', err);
        // Fallback abre e tenta imprimir
        const printWindow = window.open(url, '_blank');
        if (printWindow) {
          printWindow.print();
        }
      }
    }
  };

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxWidth: '300px' }}>
        <div 
          style={{ 
            display: 'flex', 
            backgroundColor: 'rgba(0,0,0,0.03)', 
            borderRadius: '12px', 
            padding: '12px',
            gap: '12px',
            alignItems: 'center',
            cursor: 'pointer',
            border: '1px solid rgba(0,0,0,0.05)',
            transition: 'all 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
          }}
          onClick={() => setIsPreviewOpen(true)}
          title="Visualizar PDF"
          onMouseOver={(e: React.MouseEvent<HTMLDivElement>) => {
            e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.06)';
            e.currentTarget.style.transform = 'translateY(-1px)';
            e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.03)';
          }}
          onMouseOut={(e: React.MouseEvent<HTMLDivElement>) => {
            e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.03)';
            e.currentTarget.style.transform = 'none';
            e.currentTarget.style.boxShadow = 'none';
          }}
        >
          {/* File Icon / Thumbnail */}
          <div style={{
            width: '42px', height: '52px', backgroundColor: '#ef4444',
            borderRadius: '8px', display: 'flex', alignItems: 'center',
            justifyContent: 'center', color: 'white', fontWeight: 'bold',
            fontSize: '12px', position: 'relative', overflow: 'hidden',
            boxShadow: '0 2px 8px rgba(239, 68, 68, 0.25)'
          }}>
            {thumbnail ? (
              <img src={thumbnail} alt="PDF Preview" style={{width: '100%', height: '100%', objectFit: 'cover'}} />
            ) : (
              <FileText className="h-5 w-5 text-white" />
            )}
          </div>
          
          {/* Details */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <h4 style={{ margin: '0 0 2px 0', fontSize: '13px', fontWeight: '600', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {fileName || "Documento.pdf"}
            </h4>
            <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: '500' }}>
              {size || "Visualizar"}
            </span>
          </div>
          
          {/* Quick Download */}
          <div style={{ display: 'flex', gap: '4px' }}>
            <button
              onClick={handleDownload}
              className="p-1.5 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
              title="Baixar arquivo"
            >
              <Download className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Advanced PDF Reader Modal Portal */}
      {isPreviewOpen && typeof window !== 'undefined' && ReactDOM.createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6"
          style={{ animation: 'fadeIn 0.2s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}
        >
          {/* Backdrop */}
          <div 
            className="absolute inset-0 bg-slate-900/60 dark:bg-black/80 backdrop-blur-sm"
            onClick={() => setIsPreviewOpen(false)}
          />

          {/* Modal Card */}
          <div 
            className="relative bg-white dark:bg-slate-900 w-full max-w-6xl h-[90vh] rounded-2xl flex flex-col overflow-hidden shadow-2xl border border-slate-200/80 dark:border-slate-800/80"
            style={{ animation: 'slideInUp 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/20">
              <div className="flex items-center gap-3 min-w-0 pr-4">
                <div className="p-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 shrink-0">
                  <FileText className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-800 dark:text-white truncate">
                    {fileName || 'Visualizador de PDF'}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-medium">
                    {pagesCount !== null ? `${pagesCount} ${pagesCount === 1 ? 'página' : 'páginas'}` : size || 'Lendo documento...'}
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2">
                <button
                  onClick={handlePrint}
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 rounded-xl transition-all duration-200"
                  title="Imprimir PDF"
                >
                  <Printer className="h-4.5 w-4.5" />
                </button>
                <button
                  onClick={handleDownload}
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 rounded-xl transition-all duration-200"
                  title="Baixar arquivo"
                >
                  <Download className="h-4.5 w-4.5" />
                </button>
                <button
                  onClick={handleOpenExternal}
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 rounded-xl transition-all duration-200"
                  title="Abrir em nova aba"
                >
                  <ExternalLink className="h-4.5 w-4.5" />
                </button>
                <div className="w-px h-5 bg-slate-200 dark:bg-slate-800 mx-1" />
                <button
                  onClick={() => setIsPreviewOpen(false)}
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl transition-all duration-200"
                  title="Fechar"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Modal Body / Embedded Iframe Reader */}
            <div className="flex-1 bg-slate-100/50 dark:bg-slate-950/20 relative">
              {iframeLoading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white dark:bg-slate-900 z-10">
                  <Loader2 className="h-8 w-8 text-emerald-500 animate-spin" />
                  <p className="text-xs text-slate-400 font-medium">Bypass CSP ativo - Gerando cópia de segurança em memória...</p>
                </div>
              )}
              {localBlobUrl && (
                <iframe
                  ref={iframeRef}
                  src={`${localBlobUrl}#toolbar=1&navpanes=1&scrollbar=1`}
                  className="w-full h-full border-none"
                  onLoad={() => setIframeLoading(false)}
                  title="Visualizador de PDF Avançado"
                />
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      <style>{`
        @keyframes slideInUp {
          from {
            transform: translateY(20px);
            opacity: 0;
          }
          to {
            transform: translateY(0);
            opacity: 1;
          }
        }
      `}</style>
    </>
  );
}
