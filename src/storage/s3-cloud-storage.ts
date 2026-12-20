import {
  ImageStore,
  UPLOADS_BUCKET,
  UploadSubdirectory,
} from '@/storage/image-store';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { FileStore, StoredFile } from '@/storage/file-store';
import FileManager, {
  ImageDetails,
  MAX_IMAGE_BYTES,
} from '@/storage/file-manager';
import { randomUUID } from 'node:crypto';

@Injectable()
export default class S3CloudStorage implements ImageStore, FileStore {
  constructor(
    private readonly s3Client: S3Client,
    private readonly fileManager: FileManager,
  ) {}

  async storeImage(
    imageBytes: Buffer,
    subdirectory: UploadSubdirectory,
  ): Promise<ImageDetails> {
    if (this.fileManager.withinSizeLimit(imageBytes.length)) {
      const processedImage =
        await this.fileManager.validateAndProcessImage(imageBytes);
      const imageId = randomUUID();
      const path = `${subdirectory}/${imageId}.${processedImage.extension}`;
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: UPLOADS_BUCKET,
          Key: path,
          Body: processedImage.buffer,
        }),
      );
      return {
        uuid: imageId,
        path: path,
      };
    }

    throw new BadRequestException(`Image exceeds ${MAX_IMAGE_BYTES}`);
  }

  async storeDocument(
    fileBytes: Buffer,
    subdirectory: UploadSubdirectory,
  ): Promise<StoredFile> {
    const document =
      await this.fileManager.validateAndProcessDocument(fileBytes);
    const fileId = randomUUID();
    const path = `${subdirectory}/${fileId}.${document.extension}`;
    await this.s3Client.send(
      new PutObjectCommand({
        Bucket: UPLOADS_BUCKET,
        Key: path,
        Body: document.buffer,
        ContentType: document.contentType,
      }),
    );
    return {
      uuid: fileId,
      path,
      contentType: document.contentType,
      sizeInBytes: document.buffer.length,
    };
  }

  async readFile(path: string): Promise<Buffer> {
    const object = await this.s3Client.send(
      new GetObjectCommand({ Bucket: UPLOADS_BUCKET, Key: path }),
    );
    if (!object.Body) throw new NotFoundException('File not found');
    return Buffer.from(await object.Body.transformToByteArray());
  }

  async deleteFile(path: string): Promise<void> {
    await this.s3Client.send(
      new DeleteObjectCommand({ Bucket: UPLOADS_BUCKET, Key: path }),
    );
  }
}
