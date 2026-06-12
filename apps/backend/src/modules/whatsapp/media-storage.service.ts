import * as fs from 'fs';
import * as path from 'path';

export class MediaStorageService {
    private basePath: string;

    constructor(basePath?: string) {
        if (basePath) {
            this.basePath = basePath;
        } else {
            const rawUploads = (process.env.UPLOADS_DIR || '').trim();
            if (rawUploads) {
                this.basePath = path.resolve(rawUploads, 'whatsapp');
            } else {
                // Resolves path up to project root 'Pluggor/uploads/whatsapp'
                const projectRoot = path.resolve(__dirname, '../../../../');
                this.basePath = path.join(projectRoot, 'uploads', 'whatsapp');
            }
        }
        this.ensureBaseDirectory();
    }

    private ensureBaseDirectory() {
        if (!fs.existsSync(this.basePath)) {
            fs.mkdirSync(this.basePath, { recursive: true });
        }
    }

    /**
     * Salva um arquivo seguindo a estrutura:
     * Tenant > Nome da Conexão > Número do Telefone > (imagens | pdf | xml | txt | docs | outros)
     */
    async saveMedia(
        tenantId: string,
        connectionName: string,
        phoneNumber: string,
        fileBuffer: Buffer,
        originalFilename: string,
        mimeType: string
    ): Promise<{ url: string; filename: string; path: string }> {
        const fileTypeFolder = this.getFileTypeFolder(mimeType, originalFilename);
        
        const safeConnectionName = this.sanitizeFolderName(connectionName);
        const safePhone = this.sanitizeFolderName(phoneNumber);

        const fullPath = path.join(
            this.basePath,
            tenantId,
            safeConnectionName,
            safePhone,
            fileTypeFolder
        );

        if (!fs.existsSync(fullPath)) {
            fs.mkdirSync(fullPath, { recursive: true });
        }

        const timestamp = Date.now();
        const sanitizedFilename = this.sanitizeFileName(originalFilename);
        const finalFilename = `${timestamp}-${sanitizedFilename}`;
        const filePath = path.join(fullPath, finalFilename);

        fs.writeFileSync(filePath, fileBuffer);

        // URL pública (ajuste conforme sua configuração de static files)
        const publicUrl = `/uploads/whatsapp/${tenantId}/${safeConnectionName}/${safePhone}/${fileTypeFolder}/${finalFilename}`;

        return {
            url: publicUrl,
            filename: finalFilename,
            path: filePath,
        };
    }

    private getFileTypeFolder(mimeType: string, filename: string): string {
        const lowerMime = mimeType.toLowerCase();
        const lowerName = filename.toLowerCase();

        if (lowerMime.startsWith('image/')) return 'imagens';
        if (lowerMime === 'application/pdf' || lowerName.endsWith('.pdf')) return 'pdf';
        if (lowerMime.includes('xml') || lowerName.endsWith('.xml')) return 'xml';
        if (lowerMime.includes('text') || lowerName.endsWith('.txt')) return 'txt';
        if (
            lowerMime.includes('word') ||
            lowerMime.includes('document') ||
            lowerName.endsWith('.doc') ||
            lowerName.endsWith('.docx')
        ) return 'docs';

        return 'outros';
    }

    private sanitizeFolderName(name: string): string {
        return name.replace(/[^a-zA-Z0-9-_]/g, '_').substring(0, 50);
    }

    private sanitizeFileName(filename: string): string {
        return filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    }
}
