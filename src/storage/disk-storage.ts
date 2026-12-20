import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { ImageStore, UploadSubdirectory } from '@/storage/image-store';
import FileManager, { ImageDetails } from '@/storage/file-manager';
import { FileStore, StoredFile } from '@/storage/file-store';

@Injectable()
export class DiskStorage implements ImageStore, FileStore {
  logger = new Logger(DiskStorage.name);
  fileManager = new FileManager();

  constructor(private readonly uploadDirectory: string) {}

  async storeImage(
    imageBytes: Buffer,
    subdirectory: UploadSubdirectory,
  ): Promise<ImageDetails> {
    if (!this.fileManager.withinSizeLimit(imageBytes.length))
      throw new BadRequestException('Image exceeds 5 MB');

    const destinationDirectory = join(this.uploadDirectory, subdirectory);

    await mkdir(destinationDirectory, { recursive: true });

    const imageDetails = await this.fileManager.writeImageIfSupported(
      destinationDirectory,
      imageBytes,
    );
    this.logger.log(`Stored upload ${imageDetails.uuid}`);
    return imageDetails;
  }

  async storeDocument(
    fileBytes: Buffer,
    subdirectory: UploadSubdirectory,
  ): Promise<StoredFile> {
    const document =
      await this.fileManager.validateAndProcessDocument(fileBytes);
    const fileId = randomUUID();
    const path = `${subdirectory}/${fileId}.${document.extension}`;

    await mkdir(join(this.uploadDirectory, subdirectory), { recursive: true });
    await writeFile(this.absolutePath(path), document.buffer, {
      flag: 'wx',
      mode: 0o640,
    });
    this.logger.log(`Stored document ${fileId}`);
    return {
      uuid: fileId,
      path,
      contentType: document.contentType,
      sizeInBytes: document.buffer.length,
    };
  }

  async readFile(path: string): Promise<Buffer> {
    const absolutePath = this.absolutePath(path);
    try {
      return await readFile(absolutePath);
    } catch {
      throw new NotFoundException('File not found');
    }
  }

  async deleteFile(path: string): Promise<void> {
    await rm(this.absolutePath(path), { force: true });
  }

  // Refuses any path that would land outside the upload directory.
  private absolutePath(path: string): string {
    const root = resolve(this.uploadDirectory);
    const absolutePath = resolve(root, path);
    if (!absolutePath.startsWith(root + sep))
      throw new BadRequestException('Invalid file path');
    return absolutePath;
  }
}
