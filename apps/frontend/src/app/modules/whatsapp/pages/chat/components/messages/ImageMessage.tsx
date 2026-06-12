import React from 'react';
import { IMessage } from '../../types/chat.types';
import { MediaPreview } from '../../../../components/media/MediaPreview';

interface MessageProps {
    message: IMessage;
}

const getMediaUrl = (url?: string) => {
    if (!url) return '';
    if (url.startsWith('http')) return url;
    const backendUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/api$/, '') || 'http://localhost:4000';
    return `${backendUrl}${url}`;
};

export const ImageMessage: React.FC<MessageProps> = ({ message }) => {
    return (
        <MediaPreview
            url={getMediaUrl(message.media_url)}
            mimeType={message.media_mime_type}
            filename={message.media_filename}
            caption={message.content}
            messageId={message.id}
        />
    );
};

