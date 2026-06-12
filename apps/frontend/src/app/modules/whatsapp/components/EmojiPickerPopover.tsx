import React, { useState } from 'react';
import EmojiPicker, { EmojiClickData, Theme } from 'emoji-picker-react';
import { Smile } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';

interface EmojiPickerPopoverProps {
  onEmojiSelect: (emoji: string) => void;
  className?: string;
}

export function EmojiPickerPopover({ onEmojiSelect, className }: EmojiPickerPopoverProps) {
  const [open, setOpen] = useState(false);

  const handleEmojiClick = (emojiData: EmojiClickData) => {
    onEmojiSelect(emojiData.emoji);
    // setOpen(false); // Mantém aberto para selecionar múltiplos
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className={className}>
          <Smile className="w-5 h-5 text-slate-500" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0 border-none shadow-none" side="top" align="start">
        <EmojiPicker 
            onEmojiClick={handleEmojiClick} 
            theme={Theme.AUTO}
            lazyLoadEmojis={true}
        />
      </PopoverContent>
    </Popover>
  );
}
