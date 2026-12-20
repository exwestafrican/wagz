import { UploadSubdirectory } from '@/storage/image-store';

export type StoredFile = {
  uuid: string;
  // Location of the file relative to the store's root e.g. invoices/<uuid>.pdf
  path: string;
  contentType: string;
  sizeInBytes: number;
};

// Keeps documents (PDFs and images) that are private: they are only ever read back through the server.
export abstract class FileStore {
  abstract storeDocument(
    fileBytes: Buffer,
    subdirectory: UploadSubdirectory,
  ): Promise<StoredFile>;

  abstract readFile(path: string): Promise<Buffer>;

  abstract deleteFile(path: string): Promise<void>;
}
