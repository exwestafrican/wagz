import sharp from 'sharp';
import { million } from '@/common/utils';
import {
  BadRequestException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { access, constants, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const SUPPORTED_FORMAT = {
  jpeg: {
    extension: 'jpg',
    contentType: 'image/jpeg',
  },
  png: {
    extension: 'png',
    contentType: 'image/png',
  },
  webp: {
    extension: 'webp',
    contentType: 'image/webp',
  },
};

export type ImageDetails = {
  uuid: string;
  path: string;
};

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

const PDF_SIGNATURE = Buffer.from('%PDF-');
const DOCUMENT_IMAGE_FORMATS = ['jpeg', 'png'];

export type ProcessedDocument = {
  buffer: Buffer;
  extension: string;
  contentType: string;
};

export default class FileManager {
  logger = new Logger(FileManager.name);

  constructor() {}

  async validateAndProcessImage(imageBytes: Buffer) {
    const metadata = await sharp(imageBytes, {
      limitInputPixels: million(20),
      failOn: 'error',
    }).metadata();

    if (!SUPPORTED_FORMAT[metadata.format ?? ''])
      throw new BadRequestException('Invalid image format');

    const pipeline = sharp(imageBytes, {
      limitInputPixels: 20_000_000,
      failOn: 'error',
    }).rotate(); //t automatically corrects the orientation when the image's metadata indicates that it needs correcting

    switch (metadata.format) {
      case 'jpeg':
        return {
          buffer: await pipeline.jpeg({ quality: 85 }).toBuffer(),
          extension: SUPPORTED_FORMAT.jpeg.extension,
        };
      case 'png':
        return {
          buffer: await pipeline.png({ compressionLevel: 8 }).toBuffer(),
          extension: SUPPORTED_FORMAT.png.extension,
        };
      case 'webp':
        return {
          buffer: await pipeline.webp({ quality: 85 }).toBuffer(),
          extension: SUPPORTED_FORMAT.webp.extension,
        };
      default:
        throw new BadRequestException('Unsupported image format');
    }
  }

  private isPdf(fileBytes: Buffer): boolean {
    return fileBytes.subarray(0, PDF_SIGNATURE.length).equals(PDF_SIGNATURE);
  }

  // Accepts a PDF, PNG or JPG. What the file is gets decided from its bytes, never from its name.
  async validateAndProcessDocument(
    fileBytes: Buffer,
  ): Promise<ProcessedDocument> {
    if (fileBytes.length > MAX_DOCUMENT_BYTES)
      throw new BadRequestException('File exceeds 10 MB');

    if (this.isPdf(fileBytes)) {
      return {
        buffer: fileBytes,
        extension: 'pdf',
        contentType: 'application/pdf',
      };
    }

    let format: string | undefined;
    try {
      format = (await sharp(fileBytes, { failOn: 'error' }).metadata()).format;
    } catch {
      throw new BadRequestException('File must be a PDF, PNG or JPG');
    }
    if (!format || !DOCUMENT_IMAGE_FORMATS.includes(format))
      throw new BadRequestException('File must be a PDF, PNG or JPG');

    const processedImage = await this.validateAndProcessImage(fileBytes);
    return {
      buffer: processedImage.buffer,
      extension: processedImage.extension,
      contentType: SUPPORTED_FORMAT[format as 'jpeg' | 'png'].contentType,
    };
  }

  withinSizeLimit(byteLength: number): boolean {
    return byteLength <= MAX_IMAGE_BYTES;
  }

  private async assertUploadDirectoryWritable(
    uploadDirectory: string,
  ): Promise<void> {
    try {
      await access(uploadDirectory, constants.W_OK);
    } catch {
      this.logger.error('Upload directory is not writable');
      throw new InternalServerErrorException('Upload storage is unavailable');
    }
  }

  async writeImageIfSupported(
    uploadDirectory: string,
    imageBytes: Buffer,
  ): Promise<ImageDetails> {
    if (!this.withinSizeLimit(imageBytes.length))
      throw new BadRequestException('Image exceeds 5 MB');

    await this.assertUploadDirectoryWritable(uploadDirectory);

    const processedImage = await this.validateAndProcessImage(imageBytes);

    const imageId = randomUUID();
    const path = join(
      uploadDirectory,
      `${imageId}.${processedImage.extension}`,
    );
    await writeFile(
      path,
      processedImage.buffer, // write processed image not original one -> security issue
      {
        flag: 'wx', //so it doesn't overright if exists
        mode: 0o640,
      },
    );
    return {
      uuid: imageId,
      path: path,
    };
  }
}
