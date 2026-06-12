import React from 'react';
import { MapPin, ExternalLink } from 'lucide-react';

export default function LocationMessage({ payload }: { payload: any }) {
  const loc = payload;
  if (!loc) return null;

  return (
    <div className="mb-2 p-3 bg-black/10 dark:bg-white/5 rounded-xl border border-black/5 dark:border-white/5">
      <div className="flex items-start gap-3">
        <div className="p-2 bg-emerald-500/20 rounded-full text-emerald-100">
          <MapPin className="h-5 w-5" />
        </div>
        <div className="flex-1">
          <div className="font-semibold text-xs mb-0.5">{loc.name || 'Localização'}</div>
          <div className="text-[10px] opacity-80 leading-tight mb-2">{loc.address || 'Ver no mapa'}</div>
          <a 
            href={`https://maps.google.com/?q=${loc.latitude},${loc.longitude}`} 
            target="_blank" 
            rel="noopener noreferrer"
            className="text-[11px] font-bold bg-white/20 hover:bg-white/30 transition-colors px-3 py-1.5 rounded-lg inline-flex items-center gap-1"
          >
            <ExternalLink className="h-3 w-3" /> Abrir Maps
          </a>
        </div>
      </div>
    </div>
  );
}
