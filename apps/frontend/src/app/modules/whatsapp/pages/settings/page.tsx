'use client';
import React, { useState, useCallback } from 'react';
import {
    Settings,
    Bell,
    Users,
    FileType,
    Clock,
    Save,
    Loader2,
    ToggleLeft,
    ToggleRight,
    ChevronRight,
} from 'lucide-react';
import { ModulePageGuard } from '../../components/ModulePageGuard';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import api from '@/lib/api';
import { useToast } from '@/components/ui/use-toast';

// ─── Types ────────────────────────────────────────────────────────────────────

interface DaySchedule {
    enabled: boolean;
    open: string;
    lunchStart: string;
    lunchEnd: string;
    close: string;
}

interface SettingsState {
    // Geral
    chatbotEnabled: boolean;
    chatbotSessionHours: number;
    // Notificações
    notificationSounds: boolean;
    browserNotifications: boolean;
    // Multiatendimento
    attendantNamePrefix: boolean;
    transferMessage: string;
    // Formatos
    allowedFormats: string;
    // Horário Comercial
    schedule: Record<string, DaySchedule>;
}

const DAYS: { key: string; label: string }[] = [
    { key: 'monday',    label: 'Segunda-feira' },
    { key: 'tuesday',   label: 'Terça-feira' },
    { key: 'wednesday', label: 'Quarta-feira' },
    { key: 'thursday',  label: 'Quinta-feira' },
    { key: 'friday',    label: 'Sexta-feira' },
    { key: 'saturday',  label: 'Sábado' },
    { key: 'sunday',    label: 'Domingo' },
];

const defaultDay = (): DaySchedule => ({
    enabled: false,
    open: '08:00',
    lunchStart: '12:00',
    lunchEnd: '13:00',
    close: '18:00',
});

const defaultSchedule = (): Record<string, DaySchedule> =>
    Object.fromEntries(DAYS.map(({ key }) => [key, defaultDay()]));

// ─── Toggle component ─────────────────────────────────────────────────────────

function ToggleSwitch({
    checked,
    onChange,
    label,
    description,
}: {
    checked: boolean;
    onChange: (v: boolean) => void;
    label: string;
    description?: string;
}) {
    return (
        <div className="flex items-center justify-between gap-4">
            <div>
                <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">{label}</p>
                {description && (
                    <p className="text-xs text-zinc-400 mt-0.5">{description}</p>
                )}
            </div>
            <button
                type="button"
                onClick={() => onChange(!checked)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none ${
                    checked ? 'bg-primary' : 'bg-zinc-200 dark:bg-zinc-700'
                }`}
            >
                <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-md transition-transform ${
                        checked ? 'translate-x-6' : 'translate-x-1'
                    }`}
                />
            </button>
        </div>
    );
}

// ─── Section wrapper ─────────────────────────────────────────────────────────

function Section({
    icon: Icon,
    title,
    description,
    children,
}: {
    icon: React.ElementType;
    title: string;
    description: string;
    children: React.ReactNode;
}) {
    return (
        <Card className="rounded-2xl border-zinc-100 dark:border-zinc-800 shadow-sm bg-white dark:bg-zinc-950">
            <CardHeader className="border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 rounded-t-2xl">
                <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center">
                        <Icon className="h-4 w-4 text-primary" />
                    </div>
                    <div>
                        <CardTitle className="text-base font-bold text-zinc-800 dark:text-zinc-100">{title}</CardTitle>
                        <CardDescription className="text-xs text-zinc-400 mt-0.5">{description}</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-6 space-y-5">{children}</CardContent>
        </Card>
    );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function WhatsAppSettingsPage() {
    const { toast } = useToast();
    const [saving, setSaving] = useState(false);

    const [settings, setSettings] = useState<SettingsState>({
        chatbotEnabled: false,
        chatbotSessionHours: 24,
        notificationSounds: true,
        browserNotifications: true,
        attendantNamePrefix: false,
        transferMessage: 'Você está sendo transferido para outro atendente. Aguarde um momento.',
        allowedFormats: 'jpg,jpeg,png,gif,webp,pdf,doc,docx,xls,xlsx,mp4,mp3,ogg',
        schedule: defaultSchedule(),
    });

    const set = <K extends keyof SettingsState>(key: K, value: SettingsState[K]) =>
        setSettings((prev) => ({ ...prev, [key]: value }));

    const setDayField = (day: string, field: keyof DaySchedule, value: string | boolean) =>
        setSettings((prev) => ({
            ...prev,
            schedule: {
                ...prev.schedule,
                [day]: { ...prev.schedule[day], [field]: value },
            },
        }));

    const handleSave = useCallback(async () => {
        try {
            setSaving(true);
            await api.post('/whatsapp/settings', settings);
            toast({ title: 'Configurações salvas com sucesso!' });
        } catch (error) {
            toast({ title: 'Erro ao salvar configurações', variant: 'destructive' });
        } finally {
            setSaving(false);
        }
    }, [settings, toast]);

    return (
        <ModulePageGuard resource="whatsapp" action="view_settings">
            <div className="p-8 max-w-5xl mx-auto space-y-8 animate-in fade-in duration-700">

                {/* Header */}
                <div className="flex justify-between items-end">
                    <div>
                        <h1 className="text-3xl font-black tracking-tight text-zinc-800 dark:text-zinc-100">
                            Configurações
                        </h1>
                        <p className="text-zinc-500 mt-2">
                            Personalize o comportamento do módulo WhatsApp.
                        </p>
                    </div>
                    <Button
                        onClick={handleSave}
                        disabled={saving}
                        className="rounded-xl px-6 h-11 bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20 transition-all hover:scale-105 active:scale-95"
                    >
                        {saving ? (
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        ) : (
                            <Save className="h-4 w-4 mr-2" />
                        )}
                        Salvar Configurações
                    </Button>
                </div>

                {/* ── Geral ─────────────────────────────────────────────── */}
                <Section icon={Settings} title="Geral" description="Configurações principais do chatbot.">
                    <ToggleSwitch
                        checked={settings.chatbotEnabled}
                        onChange={(v) => set('chatbotEnabled', v)}
                        label="Chatbot Habilitado"
                        description="Ativa o processamento automático de mensagens pelo chatbot."
                    />
                    <div className="border-t border-zinc-100 dark:border-zinc-800 pt-5">
                        <label className="text-xs font-black uppercase tracking-widest text-zinc-400 block mb-2">
                            Sessão do Chatbot (horas)
                        </label>
                        <div className="flex items-center gap-3">
                            <Input
                                type="number"
                                min={1}
                                max={720}
                                value={settings.chatbotSessionHours}
                                onChange={(e) => set('chatbotSessionHours', Number(e.target.value))}
                                className="w-32 rounded-xl bg-white dark:bg-zinc-900 border-zinc-100 dark:border-zinc-800 h-10 text-center font-bold"
                            />
                            <span className="text-sm text-zinc-400">horas de inatividade para encerrar sessão</span>
                        </div>
                    </div>
                </Section>

                {/* ── Notificações ──────────────────────────────────────── */}
                <Section icon={Bell} title="Notificações" description="Controle os alertas recebidos na plataforma.">
                    <ToggleSwitch
                        checked={settings.notificationSounds}
                        onChange={(v) => set('notificationSounds', v)}
                        label="Sons de Notificação"
                        description="Reproduz um som ao receber novas mensagens."
                    />
                    <div className="border-t border-zinc-100 dark:border-zinc-800 pt-5">
                        <ToggleSwitch
                            checked={settings.browserNotifications}
                            onChange={(v) => set('browserNotifications', v)}
                            label="Notificações do Navegador"
                            description="Exibe notificações push mesmo com a aba em segundo plano."
                        />
                    </div>
                </Section>

                {/* ── Multiatendimento ──────────────────────────────────── */}
                <Section icon={Users} title="Multiatendimento" description="Opções para filas e transferências de atendimento.">
                    <ToggleSwitch
                        checked={settings.attendantNamePrefix}
                        onChange={(v) => set('attendantNamePrefix', v)}
                        label="Prefixo com Nome do Atendente"
                        description="Adiciona o nome do atendente no início de cada mensagem enviada."
                    />
                    <div className="border-t border-zinc-100 dark:border-zinc-800 pt-5 space-y-2">
                        <label className="text-xs font-black uppercase tracking-widest text-zinc-400 block">
                            Mensagem de Transferência
                        </label>
                        <Input
                            value={settings.transferMessage}
                            onChange={(e) => set('transferMessage', e.target.value)}
                            placeholder="Mensagem enviada ao transferir um contato..."
                            className="rounded-xl bg-white dark:bg-zinc-900 border-zinc-100 dark:border-zinc-800 h-11"
                        />
                        <p className="text-[11px] text-zinc-400">
                            Esta mensagem é enviada automaticamente ao mover um contato entre filas.
                        </p>
                    </div>
                </Section>

                {/* ── Formatos Permitidos ───────────────────────────────── */}
                <Section icon={FileType} title="Formatos Permitidos" description="Extensões de arquivo aceitas no chat.">
                    <div className="space-y-2">
                        <label className="text-xs font-black uppercase tracking-widest text-zinc-400 block">
                            Extensões (separadas por vírgula)
                        </label>
                        <textarea
                            value={settings.allowedFormats}
                            onChange={(e) => set('allowedFormats', e.target.value)}
                            rows={3}
                            className="w-full rounded-xl bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 p-3 text-sm font-mono text-zinc-700 dark:text-zinc-300 resize-none focus:outline-none focus:ring-2 focus:ring-primary/30"
                            placeholder="jpg,png,pdf,mp4..."
                        />
                        <div className="flex flex-wrap gap-1 mt-2">
                            {settings.allowedFormats.split(',').filter(Boolean).map((ext) => (
                                <span
                                    key={ext.trim()}
                                    className="text-[9px] font-bold bg-primary/10 text-primary px-2 py-0.5 rounded-md border border-primary/20"
                                >
                                    .{ext.trim()}
                                </span>
                            ))}
                        </div>
                    </div>
                </Section>

                {/* ── Horário Comercial ─────────────────────────────────── */}
                <Section icon={Clock} title="Horário Comercial" description="Configure os horários de atendimento para cada dia da semana.">
                    <div className="overflow-x-auto -mx-2">
                        <table className="w-full min-w-[640px]">
                            <thead>
                                <tr className="text-left">
                                    <th className="px-2 pb-3 text-[10px] font-black uppercase tracking-widest text-zinc-400 w-36">Dia</th>
                                    <th className="px-2 pb-3 text-[10px] font-black uppercase tracking-widest text-zinc-400 text-center w-16">Ativo</th>
                                    <th className="px-2 pb-3 text-[10px] font-black uppercase tracking-widest text-zinc-400">Abertura</th>
                                    <th className="px-2 pb-3 text-[10px] font-black uppercase tracking-widest text-zinc-400">Almoço</th>
                                    <th className="px-2 pb-3 text-[10px] font-black uppercase tracking-widest text-zinc-400">Retorno</th>
                                    <th className="px-2 pb-3 text-[10px] font-black uppercase tracking-widest text-zinc-400">Saída</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                                {DAYS.map(({ key, label }) => {
                                    const day = settings.schedule[key];
                                    const inputCls =
                                        'rounded-lg bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 h-9 px-2 text-sm text-center w-24 focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-40 disabled:cursor-not-allowed';
                                    return (
                                        <tr key={key} className={`transition-colors ${day.enabled ? '' : 'opacity-50'}`}>
                                            <td className="py-3 px-2">
                                                <span className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                                                    {label}
                                                </span>
                                            </td>
                                            <td className="py-3 px-2 text-center">
                                                <button
                                                    type="button"
                                                    onClick={() => setDayField(key, 'enabled', !day.enabled)}
                                                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                                                        day.enabled ? 'bg-primary' : 'bg-zinc-200 dark:bg-zinc-700'
                                                    }`}
                                                >
                                                    <span
                                                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                                                            day.enabled ? 'translate-x-4' : 'translate-x-0.5'
                                                        }`}
                                                    />
                                                </button>
                                            </td>
                                            <td className="py-3 px-2">
                                                <input
                                                    type="time"
                                                    value={day.open}
                                                    onChange={(e) => setDayField(key, 'open', e.target.value)}
                                                    disabled={!day.enabled}
                                                    className={inputCls}
                                                />
                                            </td>
                                            <td className="py-3 px-2">
                                                <input
                                                    type="time"
                                                    value={day.lunchStart}
                                                    onChange={(e) => setDayField(key, 'lunchStart', e.target.value)}
                                                    disabled={!day.enabled}
                                                    className={inputCls}
                                                />
                                            </td>
                                            <td className="py-3 px-2">
                                                <input
                                                    type="time"
                                                    value={day.lunchEnd}
                                                    onChange={(e) => setDayField(key, 'lunchEnd', e.target.value)}
                                                    disabled={!day.enabled}
                                                    className={inputCls}
                                                />
                                            </td>
                                            <td className="py-3 px-2">
                                                <input
                                                    type="time"
                                                    value={day.close}
                                                    onChange={(e) => setDayField(key, 'close', e.target.value)}
                                                    disabled={!day.enabled}
                                                    className={inputCls}
                                                />
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </Section>

                {/* Save footer */}
                <div className="flex justify-end pb-4">
                    <Button
                        onClick={handleSave}
                        disabled={saving}
                        className="rounded-xl px-8 h-11 bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20 transition-all hover:scale-105 active:scale-95"
                    >
                        {saving ? (
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        ) : (
                            <Save className="h-4 w-4 mr-2" />
                        )}
                        Salvar Configurações
                    </Button>
                </div>
            </div>
        </ModulePageGuard>
    );
}
