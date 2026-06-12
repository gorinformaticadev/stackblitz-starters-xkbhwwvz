import React, { useState } from 'react';
import ReactDOM from 'react-dom';
import { FileText, FileSpreadsheet, Presentation, Archive, Download, ExternalLink, X, Loader2, FileWarning } from 'lucide-react';

interface DocumentMessageProps {
  payload: {
    fileName: string;
    size?: string;
    extension: string;
    url: string;
  };
}

export default function DocumentMessage({ payload }: { payload: DocumentMessageProps['payload'] }) {
  const { fileName, size, extension, url } = payload;
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [iframeLoading, setIframeLoading] = useState(true);

  const extLower = extension?.toLowerCase() || '';
  const isOfficeExt = ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'].includes(extLower);
  
  // Detect if url is running on localhost/127.0.0.1
  const isLocalhost = url?.includes('localhost') || url?.includes('127.0.0.1');

  // Microsoft Office Live View URL
  const officeViewerUrl = `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`;

  // Colors & Icons based on file extension
  const getDocStyles = (ext: string) => {
    switch (ext) {
      case 'docx':
      case 'doc':
        return {
          color: '#2b579a',
          label: 'DOCX',
          bgLight: 'rgba(43, 87, 154, 0.08)',
          icon: <FileText className="h-5 w-5" style={{ color: '#2b579a' }} />
        };
      case 'xlsx':
      case 'xls':
      case 'csv':
        return {
          color: '#217346',
          label: 'XLSX',
          bgLight: 'rgba(33, 115, 70, 0.08)',
          icon: <FileSpreadsheet className="h-5 w-5" style={{ color: '#217346' }} />
        };
      case 'pptx':
      case 'ppt':
        return {
          color: '#b7472a',
          label: 'PPTX',
          bgLight: 'rgba(183, 71, 42, 0.08)',
          icon: <Presentation className="h-5 w-5" style={{ color: '#b7472a' }} />
        };
      case 'zip':
      case 'rar':
        return {
          color: '#d1a120',
          label: 'ZIP',
          bgLight: 'rgba(209, 161, 32, 0.08)',
          icon: <Archive className="h-5 w-5" style={{ color: '#d1a120' }} />
        };
      default:
        return {
          color: '#64748b',
          label: ext.toUpperCase() || 'FILE',
          bgLight: 'rgba(100, 116, 139, 0.08)',
          icon: <FileText className="h-5 w-5 text-slate-500" />
        };
    }
  };

  const styles = getDocStyles(extLower);

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName || `documento.${extension}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleOpenExternal = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.open(url, '_blank');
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
            cursor: isOfficeExt ? 'pointer' : 'default',
            border: '1px solid rgba(0,0,0,0.05)',
            transition: 'all 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
          }}
          onClick={() => isOfficeExt && setIsPreviewOpen(true)}
          title={isOfficeExt ? "Visualizar Documento" : undefined}
          onMouseOver={(e: React.MouseEvent<HTMLDivElement>) => {
            if (isOfficeExt) {
              e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.06)';
              e.currentTarget.style.transform = 'translateY(-1px)';
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.03)';
            }
          }}
          onMouseOut={(e: React.MouseEvent<HTMLDivElement>) => {
            if (isOfficeExt) {
              e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.03)';
              e.currentTarget.style.transform = 'none';
              e.currentTarget.style.boxShadow = 'none';
            }
          }}
        >
          {/* File Icon / Type display */}
          <div style={{
            width: '42px', height: '52px', backgroundColor: styles.color,
            borderRadius: '8px', display: 'flex', alignItems: 'center',
            justifyContent: 'center', color: 'white', fontWeight: 'bold',
            fontSize: '12px', position: 'relative', overflow: 'hidden',
            boxShadow: `0 2px 8px ${styles.color}40`
          }}>
            {styles.label}
          </div>
          
          {/* Details */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <h4 style={{ margin: '0 0 2px 0', fontSize: '13px', fontWeight: '600', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {fileName || "Documento"}
            </h4>
            <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: '500' }}>
              {size || "Desconhecido"} • {extension?.toUpperCase() || "ARQUIVO"}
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

      {/* Advanced Office Document Reader Modal Portal */}
      {isPreviewOpen && isOfficeExt && typeof window !== 'undefined' && ReactDOM.createPortal(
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
                <div className="p-2 rounded-xl shrink-0" style={{ backgroundColor: styles.bgLight }}>
                  {styles.icon}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-800 dark:text-white truncate">
                    {fileName || 'Visualizador de Documento'}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-medium">
                    {size || 'Visualização interativa'}
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2">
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

            {/* Modal Body / Embedded Iframe or Localhost Info */}
            <div className="flex-1 bg-slate-100/50 dark:bg-slate-950/20 relative">
              {isLocalhost ? (
                /* Localhost Fallback screen */
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center max-w-lg mx-auto gap-4">
                  <div className="p-4 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                    <FileWarning className="h-10 w-10" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
                      Ambiente Local Detectado
                    </h3>
                    <p className="text-xs text-slate-400 dark:text-slate-500 font-medium mt-1">
                      A visualização online de documentos Office (Word, Excel, PowerPoint) é renderizada de forma integrada através do servidor Web da Microsoft. Este serviço exige que o arquivo seja acessível através de um link de rede pública e não funciona em localhost.
                    </p>
                  </div>
                  <div className="flex gap-3 mt-2">
                    <button
                      onClick={handleDownload}
                      className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 shadow-sm transition-all duration-200"
                    >
                      <Download className="h-4 w-4" />
                      Baixar Arquivo
                    </button>
                    <button
                      onClick={handleOpenExternal}
                      className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-350 font-semibold text-xs rounded-xl flex items-center gap-1.5 transition-all duration-200"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Abrir Nova Aba
                    </button>
                  </div>
                </div>
              ) : (
                /* Production Viewer Embed */
                <>
                  {iframeLoading && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white dark:bg-slate-900 z-10">
                      <Loader2 className="h-8 w-8 text-emerald-500 animate-spin" />
                      <p className="text-xs text-slate-400 font-medium">Buscando documento nos servidores Office Online...</p>
                    </div>
                  )}
                  <iframe
                    src={officeViewerUrl}
                    className="w-full h-full border-none"
                    onLoad={() => setIframeLoading(false)}
                    title="Visualizador Office Microsoft"
                  />
                </>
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
