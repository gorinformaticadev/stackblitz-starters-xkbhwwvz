import React from 'react';

const formatWhatsAppText = (text: string) => {
    if (!text) return null;
    let formatted = text.replace(/\*(.*?)\*/g, '<strong>$1</strong>');
    formatted = formatted.replace(/_(.*?)_/g, '<em>$1</em>');
    formatted = formatted.replace(/~(.*?)~/g, '<del>$1</del>');
    formatted = formatted.replace(/```(.*?)```/g, '<code>$1</code>');
    formatted = formatted.replace(/\n/g, '<br/>');
    return <span dangerouslySetInnerHTML={{ __html: formatted }} />;
};

interface TextMessagePayload {
  text: string;
}

export default function TextMessage({ payload }: { payload: TextMessagePayload }) {
  return (
    <>
      {formatWhatsAppText(payload.text)}
    </>
  );
}
