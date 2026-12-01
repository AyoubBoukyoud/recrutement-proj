import * as DocumentPicker from 'expo-document-picker';

export type PickedFile = { uri: string; name: string; type: string; blob?: File | null };

/**
 * A CV or certificate is nearly always a PDF, so this uses the document
 * picker rather than the photo library — the old image-only path could not
 * select one, and hardcoded every upload as document.jpg regardless of what
 * it was.
 */
export async function pickDocumentFile(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/jpeg', 'image/png'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets?.[0]) return null;

  const asset = result.assets[0];
  return {
    uri: asset.uri,
    name: asset.name ?? 'document',
    type: asset.mimeType ?? 'application/octet-stream',
    blob: asset.file,
  };
}
