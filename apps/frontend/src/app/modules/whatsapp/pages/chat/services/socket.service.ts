import { io, Socket } from 'socket.io-client';
import api from '@/lib/api';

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
        return hashArray
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('')
            .substring(0, 32);
    } catch {
        return 'fallback-key-32-chars-long-12345';
    }
};

// Criptografia simples XOR (melhor que texto plano)
const encrypt = async (text: string): Promise<string> => {
    try {
        const key = await getEncryptionKey();
        let result = '';
        for (let i = 0; i < text.length; i++) {
            result += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
        }
        return btoa(result);
    } catch {
        return btoa(text); // Fallback sem criptografia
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
        try {
            return atob(encryptedText); // Fallback sem descriptografia
        } catch {
            return '';
        }
    }
};

const getToken = async (): Promise<string | null> => {
    if (typeof window !== 'undefined') {
        try {
            // Tentar ler do cookie primeiro
            const cookies = document.cookie.split(';');
            const tokenCookie = cookies.find((c) => c.trim().startsWith('accessToken='));
            if (tokenCookie) {
                return tokenCookie.split('=')[1];
            }
        } catch {
            // Ignora erro ao ler cookie
        }

        // Fallback para sessionStorage
        const encrypted = sessionStorage.getItem('@App:token');
        if (encrypted) {
            return await decrypt(encrypted);
        }
    }
    return null;
};

class SocketService {
    private socket: Socket | null = null;
    private listeners: Map<string, Function[]> = new Map();

    async connect() {
        if (this.socket) return this.socket;

        const apiBase = api.defaults.baseURL || '';
        const origin = apiBase.replace(/\/api$/, '') || 'http://localhost:4000';
        const token = await getToken();

        this.socket = io(`${origin}/whatsapp`, {
            auth: { token },
            transports: ['websocket', 'polling'],
            reconnectionAttempts: 5,
            reconnectionDelay: 1000,
        });

        this.setupCoreListeners();
        return this.socket;
    }

    private setupCoreListeners() {
        if (!this.socket) return;

        this.socket.on('connect', () => {
            // Socket connected
        });

        this.socket.on('disconnect', () => {
            // Socket disconnected
        });

        // Forward all dynamic events to registered listeners
        this.socket.onAny((event, ...args) => {
            const handlers = this.listeners.get(event);
            if (handlers) {
                handlers.forEach(fn => fn(...args));
            }
        });
    }

    on(event: string, callback: Function) {
        if (!this.listeners.has(event)) {
            this.listeners.set(event, []);
        }
        this.listeners.get(event)?.push(callback);
    }

    off(event: string, callback: Function) {
        const handlers = this.listeners.get(event);
        if (handlers) {
            this.listeners.set(event, handlers.filter(fn => fn !== callback));
        }
    }

    disconnect() {
        if (this.socket) {
            this.socket.disconnect();
            this.socket = null;
        }
        this.listeners.clear();
    }

    getSocket() {
        return this.socket;
    }
}

export const socketService = new SocketService();
