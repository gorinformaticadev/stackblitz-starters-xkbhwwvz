import React from 'react';
import { IMessage } from '../../types/chat.types';
import { TextMessage } from './TextMessage';
import { ImageMessage } from './ImageMessage';
import { AudioMessage } from './AudioMessage';
import { SystemMessage } from './SystemMessage';
import { InteractiveMessage } from './InteractiveMessage';
import { InteractiveReplyMessage } from './InteractiveReplyMessage';
import { PollMessage } from './PollMessage';
import { EventMessage } from './EventMessage';
import { FlowReplyMessage } from './FlowReplyMessage';
import { UnsupportedMessage } from './UnsupportedMessage';

interface MessageRendererProps {
    message: IMessage;
}

export const MessageRenderer: React.FC<MessageRendererProps> = ({ message }) => {
    switch (message.type) {
        case 'imageMessage':
            return <ImageMessage message={message} />;
        case 'audioMessage':
            return <AudioMessage message={message} />;
        case 'system':
        case 'revoke':
            return <SystemMessage message={message} />;
        case 'interactive':
            return <InteractiveMessage message={message} />;
        case 'interactive_reply':
            return <InteractiveReplyMessage message={message} />;
        case 'poll':
            return <PollMessage message={message} />;
        case 'event':
            return <EventMessage message={message} />;
        case 'flow_reply':
            return <FlowReplyMessage message={message} />;
        case 'unsupported':
            return <UnsupportedMessage message={message} />;
        case 'text':
        case 'extendedTextMessage':
        case 'conversation':
        default:
            return <TextMessage message={message} />;
    }
};
