import TextMessage from './TextMessage';
import LinkPreviewMessage from './LinkPreviewMessage';
import ImageMessage from './ImageMessage';
import VideoMessage from './VideoMessage';
import AudioMessage from './AudioMessage';
import PdfMessage from './PdfMessage';
import DocumentMessage from './DocumentMessage';
import ContactMessage from './ContactMessage';
import LocationMessage from './LocationMessage';
import LiveLocationMessage from './LiveLocationMessage';
import ButtonMessage from './ButtonMessage';
import ListMessage from './ListMessage';
import StickerMessage from './StickerMessage';
import ProductMessage from './ProductMessage';
import PollMessage from './PollMessage';
import TemplateMessage from './TemplateMessage';

export const messageRenderers = {
  text: TextMessage,
  link_preview: LinkPreviewMessage,
  image: ImageMessage,
  video: VideoMessage,
  audio: AudioMessage,
  pdf: PdfMessage,
  document: DocumentMessage,
  contact: ContactMessage,
  location: LocationMessage,
  live_location: LiveLocationMessage,
  buttons: ButtonMessage,
  list: ListMessage,
  sticker: StickerMessage,
  product: ProductMessage,
  poll: PollMessage,
  template: TemplateMessage,
};
