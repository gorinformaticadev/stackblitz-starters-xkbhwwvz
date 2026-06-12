'use client';

import React, { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  CheckCircle2,
  Pencil,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  Signal,
  Smartphone,
  Star,
  Trash2,
  Unlink,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/components/ui/use-toast';
import api from '@/lib/api';

import { ModulePageGuard } from '../../components/ModulePageGuard';

type ConnectionStatus = 'connected' | 'disconnected' | 'qr_ready' | 'connecting';
type ProviderType = 'baileys' | 'whaileys' | 'evolution';

type BackendConnection = {
  id: string;
  name: string;
  status?: ConnectionStatus;
  qr_code?: string | null;
  qrCode?: string | null;
  phone_number?: string | null;
  phoneNumber?: string | null;
  business_name?: string | null;
  businessName?: string | null;
  api_type?: ProviderType | null;
  apiType?: ProviderType | null;
  api_url?: string | null;
  apiUrl?: string | null;
  display_number?: number | null;
  displayNumber?: number | null;
  color?: string | null;
  is_default?: boolean | null;
  isDefault?: boolean | null;
  allowed_queue_ids?: string[] | null;
  allowedQueueIds?: string[] | null;
  default_queue_id?: string | null;
  defaultQueueId?: string | null;
};

type Connection = {
  id: string;
  name: string;
  status: ConnectionStatus;
  qr: string | null;
  phone: string | null;
  profileName: string | null;
  provider: ProviderType;
  apiUrl: string | null;
  displayNumber: number | null;
  color: string;
  isDefault: boolean;
  allowedQueueIds: string[];
  defaultQueueId: string | null;
};

const POLLING_INTERVAL_MS = 2500;
const CONNECTION_COLORS = ['#16a34a', '#2563eb', '#dc2626', '#9333ea', '#ea580c', '#0891b2', '#475569'];

const getProviderLabel = (provider: ProviderType) => {
  if (provider === 'baileys') return 'Baileys';
  if (provider === 'whaileys') return 'Whaileys';
  return 'Evolution API';
};

const normalizeConnection = (raw: BackendConnection): Connection => ({
  id: raw.id,
  name: raw.name || 'WhatsApp',
  status: raw.status || 'disconnected',
  qr: raw.qr_code || raw.qrCode || null,
  phone: raw.phone_number || raw.phoneNumber || null,
  profileName: raw.business_name || raw.businessName || null,
  provider: raw.api_type || raw.apiType || 'baileys',
  apiUrl: raw.api_url || raw.apiUrl || null,
  displayNumber: raw.display_number || raw.displayNumber || null,
  color: raw.color || '#16a34a',
  isDefault: Boolean(raw.is_default ?? raw.isDefault),
  allowedQueueIds: raw.allowed_queue_ids || raw.allowedQueueIds || [],
  defaultQueueId: raw.default_queue_id || raw.defaultQueueId || null,
});

const extractQr = (payload: unknown): string | null => {
  if (typeof payload === 'string') return payload.trim() || null;
  if (!payload || typeof payload !== 'object') return null;

  const value = payload as {
    qr?: string;
    qrcode?: string;
    qrCode?: string;
    qr_code?: string;
  };

  return value.qr || value.qrcode || value.qrCode || value.qr_code || null;
};

const compactId = (id: string) => (id.length > 12 ? `${id.slice(0, 8)}...${id.slice(-4)}` : id);

const getStatusCopy = (connection: Connection) => {
  if (connection.status === 'connected') {
    return { label: 'Conectado', detail: 'Credenciais salvas', variant: 'default' as const };
  }

  if (connection.status === 'qr_ready' && connection.qr) {
    return { label: 'QR disponivel', detail: 'Aguardando leitura', variant: 'secondary' as const };
  }

  if (connection.status === 'connecting') {
    return { label: 'Conectando', detail: 'Solicitando QR', variant: 'outline' as const };
  }

  return { label: 'Desconectado', detail: 'Sem conexao ativa', variant: 'outline' as const };
};

export default function WhatsappConnectionPage() {
  const { toast } = useToast();
  const [connections, setConnections] = useState<Connection[]>([]);
  const [name, setName] = useState('Atendimento');
  const [provider, setProvider] = useState<ProviderType>('baileys');
  const [color, setColor] = useState(CONNECTION_COLORS[0]);
  const [apiUrl, setApiUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [makeDefault, setMakeDefault] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Estados para Filas
  const [queues, setQueues] = useState<{ id: string; name: string; color: string }[]>([]);
  const [selectedQueues, setSelectedQueues] = useState<string[]>([]);
  const [defaultQueueId, setDefaultQueueId] = useState<string>('');

  const hasPendingConnection = useMemo(
    () => connections.some((connection) => connection.status === 'connecting' || connection.status === 'qr_ready'),
    [connections],
  );

  // Carregar as filas disponíveis
  useEffect(() => {
    api.get('/whatsapp/queues')
      .then((res) => {
        setQueues(Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {});
  }, []);

  const resetForm = () => {
    setName('');
    setProvider('baileys');
    setColor(CONNECTION_COLORS[0]);
    setApiUrl('');
    setApiKey('');
    setMakeDefault(false);
    setSelectedQueues([]);
    setDefaultQueueId('');
    setEditingId(null);
  };

  const startEdit = (connection: Connection) => {
    setEditingId(connection.id);
    setName(connection.name);
    setProvider(connection.provider);
    setColor(connection.color);
    setApiUrl(connection.apiUrl || '');
    setApiKey('');
    setMakeDefault(connection.isDefault);
    setSelectedQueues(connection.allowedQueueIds || []);
    setDefaultQueueId(connection.defaultQueueId || '');
  };

  const readConnections = useCallback(async (silent = false) => {
    try {
      if (!silent) setRefreshing(true);

      const response = await api.get('/whatsapp/sessions');
      const parsed = Array.isArray(response.data)
        ? response.data.map((item: BackendConnection) => normalizeConnection(item))
        : [];

      const completed = await Promise.all(
        parsed.map(async (connection) => {
          if (connection.qr || !['connecting', 'qr_ready'].includes(connection.status)) {
            return connection;
          }

          try {
            const qrResponse = await api.get(`/whatsapp/sessions/${connection.id}/qr`);
            const qr = extractQr(qrResponse.data);
            return qr ? { ...connection, qr, status: 'qr_ready' as const } : connection;
          } catch {
            return connection;
          }
        }),
      );

      setConnections(completed);
      setLastRefresh(new Date());
    } catch {
      toast({
        title: 'Falha ao carregar conexoes',
        description: 'O servidor nao retornou as sessoes do WhatsApp.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    void readConnections(true);
  }, [readConnections]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void readConnections(true);
    }, hasPendingConnection ? POLLING_INTERVAL_MS : 7000);

    return () => window.clearInterval(interval);
  }, [hasPendingConnection, readConnections]);

  const saveConnection = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedName = name.trim();
    if (!trimmedName) {
      toast({
        title: 'Informe um nome',
        description: 'A conexao precisa de um identificador curto.',
        variant: 'destructive',
      });
      return;
    }

    if (provider === 'evolution' && (!apiUrl.trim() || !apiKey.trim())) {
      toast({
        title: 'Dados da Evolution API',
        description: 'Informe a URL e a API key para criar essa conexao.',
        variant: 'destructive',
      });
      return;
    }

    try {
      setCreating(true);
      const payload = {
        name: trimmedName,
        apiType: provider,
        isDefault: makeDefault,
        color,
        apiUrl: provider === 'evolution' ? apiUrl.trim() : undefined,
        apiKey: provider === 'evolution' && apiKey.trim() ? apiKey.trim() : undefined,
        allowedQueueIds: selectedQueues,
        defaultQueueId: defaultQueueId && defaultQueueId !== 'none' ? defaultQueueId : null,
      };

      const response = editingId
        ? await api.put(`/whatsapp/sessions/${editingId}`, payload)
        : await api.post('/whatsapp/sessions', payload);

      const saved = normalizeConnection(response.data);
      setConnections((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
      resetForm();
      toast({
        title: editingId ? 'Conexao atualizada' : 'Conexao criada',
        description: `${getProviderLabel(provider)} foi salvo.`,
      });
      window.setTimeout(() => void readConnections(true), 1000);
    } catch {
      toast({
        title: 'Nao foi possivel criar a conexao',
        description: 'Verifique o backend do modulo WhatsApp.',
        variant: 'destructive',
      });
    } finally {
      setCreating(false);
    }
  };

  const requestQr = async (connectionId: string) => {
    try {
      setBusyId(connectionId);
      setConnections((current) =>
        current.map((connection) =>
          connection.id === connectionId ? { ...connection, status: 'connecting', qr: null } : connection,
        ),
      );

      const response = await api.put(`/whatsapp/sessions/${connectionId}`, {
        status: 'connected',
        forceNewQr: true,
      });

      const updated = normalizeConnection(response.data);
      setConnections((current) =>
        current.map((connection) =>
          connection.id === connectionId ? { ...connection, ...updated } : connection,
        ),
      );
      toast({ title: 'QR solicitado', description: 'Aguardando o provedor retornar o QR.' });
      window.setTimeout(() => void readConnections(true), 1200);
    } catch {
      setConnections((current) =>
        current.map((connection) =>
          connection.id === connectionId ? { ...connection, status: 'disconnected', qr: null } : connection,
        ),
      );
      toast({
        title: 'QR nao gerado',
        description: 'O backend nao conseguiu iniciar o provedor selecionado.',
        variant: 'destructive',
      });
    } finally {
      setBusyId(null);
    }
  };

  const disconnectConnection = async (connectionId: string) => {
    const confirmed = window.confirm('Desconectar e remover as credenciais desta instancia?');
    if (!confirmed) return;

    try {
      setBusyId(connectionId);
      await api.put(`/whatsapp/sessions/${connectionId}`, { status: 'disconnected' });
      await readConnections(true);
      toast({ title: 'Conexao encerrada' });
    } catch {
      toast({
        title: 'Falha ao desconectar',
        description: 'O servidor recusou a operacao.',
        variant: 'destructive',
      });
    } finally {
      setBusyId(null);
    }
  };

  const removeConnection = async (connectionId: string) => {
    const confirmed = window.confirm('Excluir esta conexao do WhatsApp?');
    if (!confirmed) return;

    try {
      setBusyId(connectionId);
      await api.delete(`/whatsapp/sessions/${connectionId}`);
      setConnections((current) => current.filter((connection) => connection.id !== connectionId));
      toast({ title: 'Conexao excluida' });
    } catch {
      toast({
        title: 'Falha ao excluir',
        description: 'A sessao permanece cadastrada.',
        variant: 'destructive',
      });
    } finally {
      setBusyId(null);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedId((current) => (current === id ? null : id));
  };

  const setDefaultConnection = async (connectionId: string) => {
    try {
      setBusyId(connectionId);
      const response = await api.put(`/whatsapp/sessions/${connectionId}`, { isDefault: true });
      const updated = normalizeConnection(response.data);
      setConnections((current) =>
        current.map((connection) => ({
          ...connection,
          isDefault: connection.id === updated.id,
        })),
      );
      toast({ title: 'Conexao padrao atualizada' });
    } catch {
      toast({
        title: 'Falha ao definir padrao',
        description: 'O servidor recusou a alteracao.',
        variant: 'destructive',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ModulePageGuard resource="whatsapp" action="view_connections">
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 sm:p-6 lg:p-8">
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-widest text-skin-text-muted">
              WhatsApp
            </p>
            <h1 className="mt-2 text-2xl font-semibold text-skin-text sm:text-3xl">
              Conexoes
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-skin-text-muted">
              Conecte canais usando Baileys, Whaileys ou Evolution API.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {lastRefresh && (
              <span className="hidden text-xs text-skin-text-muted sm:inline">
                Atualizado {lastRefresh.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => void readConnections(false)}
              disabled={refreshing}
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              Atualizar
            </Button>
          </div>
        </header>

        <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-4">
            {loading ? (
              <Card>
                <CardContent className="flex min-h-[280px] flex-col items-center justify-center gap-3 py-10">
                  <Loader2 className="h-8 w-8 animate-spin text-skin-text-muted" />
                  <p className="text-sm text-skin-text-muted">Carregando conexoes...</p>
                </CardContent>
              </Card>
            ) : connections.length === 0 ? (
              <Card>
                <CardContent className="flex min-h-[280px] flex-col items-center justify-center gap-4 py-10 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-lg border border-skin-border bg-skin-surface-hover">
                    <Smartphone className="h-7 w-7 text-skin-text-muted" />
                  </span>
                  <div>
                    <h2 className="text-base font-semibold text-skin-text">Nenhuma conexao cadastrada</h2>
                    <p className="mt-1 text-sm text-skin-text-muted">
                      Crie uma instancia para receber o QR Code.
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : (
               connections.map((connection) => {
                 const status = getStatusCopy(connection);
                 const isBusy = busyId === connection.id;
                 const canShowQr = connection.status === 'qr_ready' && Boolean(connection.qr);
                 const isConnected = connection.status === 'connected';
                 const isConnecting = connection.status === 'connecting';
                 const isExpanded = expandedId === connection.id;
 
                 return (
                   <Card key={connection.id} className="overflow-hidden border border-skin-border/60 shadow-sm transition-all hover:shadow-md">
                     <CardHeader
                       className="border-b border-skin-border/70 cursor-pointer select-none"
                       onClick={() => toggleExpand(connection.id)}
                     >
                       <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                         <div className="flex min-w-0 items-start gap-3">
                           <span
                             className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border text-sm font-semibold text-white"
                             style={{ backgroundColor: connection.color, borderColor: connection.color }}
                           >
                             {isConnected ? (
                               <CheckCircle2 className="h-5 w-5" />
                             ) : isConnecting ? (
                               <Loader2 className="h-5 w-5 animate-spin" />
                             ) : canShowQr ? (
                               <QrCode className="h-5 w-5" />
                             ) : (
                               <span>#{connection.displayNumber || '?'}</span>
                             )}
                           </span>
                           <div className="min-w-0">
                             <div className="flex flex-wrap items-center gap-2">
                               <CardTitle className="truncate text-base">{connection.name}</CardTitle>
                               <Badge variant="outline">#{connection.displayNumber || '?'}</Badge>
                               {connection.isDefault && (
                                 <Badge variant="secondary" className="gap-1">
                                   <Star className="h-3 w-3" />
                                   Padrao
                                 </Badge>
                               )}
                             </div>
                             <CardDescription className="mt-1">
                               {getProviderLabel(connection.provider)} - {compactId(connection.id)}
                             </CardDescription>
                           </div>
                         </div>
 
                         <div className="flex items-center gap-3">
                           <Badge variant={status.variant} className="w-fit">
                             {status.label}
                           </Badge>
                           <Button
                             type="button"
                             variant="ghost"
                             size="icon"
                             className="h-8 w-8 text-skin-text-muted"
                             onClick={(e) => {
                               e.stopPropagation();
                               toggleExpand(connection.id);
                             }}
                           >
                             {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                           </Button>
                         </div>
                       </div>
                     </CardHeader>

                     <div
                       className={`overflow-hidden transition-all duration-300 ease-in-out ${
                         isExpanded ? 'max-h-[800px] opacity-100' : 'max-h-0 opacity-0'
                       }`}
                     >
                       <CardContent className="grid gap-5 pt-6 lg:grid-cols-[260px_minmax(0,1fr)]">
                      <div className="flex min-h-[260px] items-center justify-center rounded-lg border border-dashed border-skin-border bg-skin-surface-hover p-5">
                        {canShowQr && connection.qr ? (
                          <div className="rounded-lg bg-white p-3 shadow-sm">
                            <QRCodeSVG
                              value={connection.qr}
                              size={212}
                              level="M"
                              marginSize={4}
                              title={`QR ${connection.name}`}
                            />
                          </div>
                        ) : isConnected ? (
                          <div className="text-center">
                            <CheckCircle2 className="mx-auto h-14 w-14 text-skin-success" />
                            <p className="mt-3 text-sm font-medium text-skin-text">Sessao conectada</p>
                          </div>
                        ) : isConnecting ? (
                          <div className="text-center">
                            <Loader2 className="mx-auto h-12 w-12 animate-spin text-skin-text-muted" />
                            <p className="mt-3 text-sm text-skin-text-muted">Aguardando QR...</p>
                          </div>
                        ) : (
                          <div className="text-center">
                            <QrCode className="mx-auto h-12 w-12 text-skin-text-muted" />
                            <p className="mt-3 text-sm text-skin-text-muted">QR indisponivel</p>
                          </div>
                        )}
                      </div>

                      <div className="grid content-between gap-5">
                        <dl className="grid gap-3 sm:grid-cols-2">
                          <div className="rounded-lg border border-skin-border bg-skin-surface-hover p-3">
                            <dt className="text-xs text-skin-text-muted">Estado</dt>
                            <dd className="mt-1 text-sm font-medium text-skin-text">{status.detail}</dd>
                          </div>
                          <div className="rounded-lg border border-skin-border bg-skin-surface-hover p-3">
                            <dt className="text-xs text-skin-text-muted">Telefone</dt>
                            <dd className="mt-1 truncate text-sm font-medium text-skin-text">
                              {connection.phone ? `+${connection.phone}` : 'Nao vinculado'}
                            </dd>
                          </div>
                          <div className="rounded-lg border border-skin-border bg-skin-surface-hover p-3">
                            <dt className="text-xs text-skin-text-muted">Perfil</dt>
                            <dd className="mt-1 truncate text-sm font-medium text-skin-text">
                              {connection.profileName || 'Sem perfil'}
                            </dd>
                          </div>
                          <div className="rounded-lg border border-skin-border bg-skin-surface-hover p-3">
                            <dt className="text-xs text-skin-text-muted">Provedor</dt>
                            <dd className="mt-1 truncate text-sm font-medium text-skin-text">
                              {getProviderLabel(connection.provider)}
                            </dd>
                          </div>
                        </dl>

                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            onClick={() => void requestQr(connection.id)}
                            disabled={isBusy || isConnecting}
                          >
                            {isBusy ? (
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            ) : (
                              <QrCode className="mr-2 h-4 w-4" />
                            )}
                            {isConnected ? 'Renovar conexao' : 'Gerar QR'}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => startEdit(connection)}
                            disabled={isBusy}
                          >
                            <Pencil className="mr-2 h-4 w-4" />
                            Editar
                          </Button>
                          {!connection.isDefault && (
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => void setDefaultConnection(connection.id)}
                              disabled={isBusy}
                            >
                              <Star className="mr-2 h-4 w-4" />
                              Definir padrao
                            </Button>
                          )}
                          {isConnected && (
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => void disconnectConnection(connection.id)}
                              disabled={isBusy}
                            >
                              <Unlink className="mr-2 h-4 w-4" />
                              Desconectar
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => void removeConnection(connection.id)}
                            disabled={isBusy}
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            Excluir
                          </Button>
                         </div>
                       </div>
                     </CardContent>
                     </div>
                   </Card>
                );
              })
            )}
          </div>

          <Card className="h-fit">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Plus className="h-4 w-4" />
                {editingId ? 'Editar conexao' : 'Nova conexao'}
              </CardTitle>
              <CardDescription>
                {editingId ? 'Atualize nome, cor e padrao.' : 'Escolha o provedor da instancia.'}
              </CardDescription>
            </CardHeader>
            <form onSubmit={saveConnection}>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="whatsapp-connection-name">Nome</Label>
                  <Input
                    id="whatsapp-connection-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Ex: Suporte"
                    disabled={creating}
                    autoComplete="off"
                  />
                </div>

                <div className="rounded-lg border border-skin-border bg-skin-surface-hover p-3">
                  <Label htmlFor="whatsapp-provider">Provedor</Label>
                  <Select
                    value={provider}
                    onValueChange={(value) => setProvider(value as ProviderType)}
                    disabled={Boolean(editingId)}
                  >
                    <SelectTrigger id="whatsapp-provider" className="mt-2">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="baileys">Baileys local</SelectItem>
                      <SelectItem value="whaileys">Whaileys local</SelectItem>
                      <SelectItem value="evolution">Evolution API</SelectItem>
                    </SelectContent>
                  </Select>
                  <div className="mt-3 flex items-center gap-3">
                    <Signal className="h-4 w-4 text-skin-text-muted" />
                    <p className="text-xs text-skin-text-muted">
                      {provider === 'evolution'
                        ? 'Usa uma instancia remota da Evolution API.'
                        : 'Usa socket local e envia o QR bruto para esta tela.'}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Cor da conexao</Label>
                  <div className="flex flex-wrap gap-2">
                    {CONNECTION_COLORS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        aria-label={`Selecionar cor ${item}`}
                        className="h-8 w-8 rounded-full border-2 transition-transform hover:scale-105"
                        style={{
                          backgroundColor: item,
                          borderColor: color === item ? '#111827' : 'transparent',
                        }}
                        onClick={() => setColor(item)}
                        disabled={creating}
                      />
                    ))}
                  </div>
                </div>

                {provider === 'evolution' && (
                  <div className="space-y-4 rounded-lg border border-skin-border p-3">
                    <div className="space-y-2">
                      <Label htmlFor="whatsapp-evolution-url">URL da Evolution API</Label>
                      <Input
                        id="whatsapp-evolution-url"
                        value={apiUrl}
                        onChange={(event) => setApiUrl(event.target.value)}
                        placeholder="https://evolution.exemplo.com"
                        disabled={creating}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="whatsapp-evolution-key">API key</Label>
                      <Input
                        id="whatsapp-evolution-key"
                        type="password"
                        value={apiKey}
                        onChange={(event) => setApiKey(event.target.value)}
                        placeholder="Chave da Evolution API"
                        disabled={creating}
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 rounded-lg border border-skin-border p-3">
                  <div>
                    <Label htmlFor="whatsapp-default-session">Definir como padrao</Label>
                    <p className="mt-1 text-xs text-skin-text-muted">Usar em envios automaticos.</p>
                  </div>
                  <Switch
                    id="whatsapp-default-session"
                    checked={makeDefault}
                    onCheckedChange={setMakeDefault}
                    disabled={creating}
                  />
                </div>

                <div className="space-y-4 rounded-lg border border-skin-border p-3">
                  <div>
                    <Label>Filas permitidas</Label>
                    <p className="mt-1 text-xs text-skin-text-muted">Selecione as filas que poderão usar esta conexão.</p>
                  </div>
                  <div className="grid gap-2">
                    {queues.length === 0 ? (
                      <p className="text-sm text-skin-text-muted">Nenhuma fila cadastrada.</p>
                    ) : (
                      queues.map((queue) => (
                        <div key={queue.id} className="flex items-center space-x-2">
                          <Checkbox
                            id={`queue-${queue.id}`}
                            checked={selectedQueues.includes(queue.id)}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedQueues([...selectedQueues, queue.id]);
                              } else {
                                setSelectedQueues(selectedQueues.filter((id) => id !== queue.id));
                                if (defaultQueueId === queue.id) {
                                  setDefaultQueueId('');
                                }
                              }
                            }}
                            disabled={creating}
                          />
                          <Label
                            htmlFor={`queue-${queue.id}`}
                            className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 flex items-center gap-2 cursor-pointer"
                          >
                            <span
                              className="h-3 w-3 rounded-full"
                              style={{ backgroundColor: queue.color }}
                            />
                            {queue.name}
                          </Label>
                        </div>
                      ))
                    )}
                  </div>
                  
                  {selectedQueues.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-skin-border">
                      <Label htmlFor="whatsapp-default-queue">Fila padrão automática</Label>
                      <p className="mt-1 text-xs text-skin-text-muted mb-2">Fila selecionada por padrão em novos chats.</p>
                      <Select
                        value={defaultQueueId || 'none'}
                        onValueChange={(val) => setDefaultQueueId(val === 'none' ? '' : val)}
                        disabled={creating}
                      >
                        <SelectTrigger id="whatsapp-default-queue">
                          <SelectValue placeholder="Selecione uma fila padrão" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Nenhuma</SelectItem>
                          {queues
                            .filter((q) => selectedQueues.includes(q.id))
                            .map((queue) => (
                              <SelectItem key={queue.id} value={queue.id}>
                                {queue.name}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>
              </CardContent>
              <CardFooter>
                <div className="flex w-full gap-2">
                  {editingId && (
                    <Button type="button" variant="outline" onClick={resetForm} disabled={creating}>
                      Cancelar
                    </Button>
                  )}
                  <Button type="submit" className="flex-1" disabled={creating}>
                    {creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                    {editingId ? 'Salvar alteracoes' : 'Criar instancia'}
                  </Button>
                </div>
              </CardFooter>
            </form>
          </Card>
        </section>
      </main>
    </ModulePageGuard>
  );
}
