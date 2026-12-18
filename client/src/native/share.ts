import { Share } from '@capacitor/share';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { isNative } from './platform';
import { notifySuccess } from './haptics';

export async function shareTextContent(options: { title: string; text: string }): Promise<'shared' | 'copied' | 'failed'> {
  if (isNative()) {
    try {
      await Share.share({
        title: options.title,
        text: options.text,
        dialogTitle: options.title,
      });
      void notifySuccess();
      return 'shared';
    } catch {
      // User cancelled or share unavailable; try clipboard
    }
  }

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ title: options.title, text: options.text });
      return 'shared';
    } catch {
      // Fall through to clipboard
    }
  }

  try {
    await navigator.clipboard?.writeText(options.text);
    void notifySuccess();
    return 'copied';
  } catch {
    return 'failed';
  }
}

export async function shareHtmlDocument(options: { filename: string; title: string; html: string }): Promise<boolean> {
  if (!isNative()) {
    return false;
  }
  try {
    const written = await Filesystem.writeFile({
      path: options.filename,
      data: options.html,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({
      title: options.title,
      url: written.uri,
      dialogTitle: options.title,
    });
    void notifySuccess();
    return true;
  } catch {
    return false;
  }
}
