import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DiskStorage } from '@/storage/disk-storage';
import FileManager, { MAX_DOCUMENT_BYTES } from '@/storage/file-manager';
import { UPLOADS_BUCKET, UploadSubdirectory } from '@/storage/image-store';
import S3CloudStorage from '@/storage/s3-cloud-storage';
import { imageBytes } from '@/storage/test.common';

const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');

describe('storing private documents on disk', () => {
  let uploadDirectory: string;
  let diskStorage: DiskStorage;

  beforeEach(async () => {
    uploadDirectory = await mkdtemp(join(tmpdir(), 'documents-'));
    diskStorage = new DiskStorage(uploadDirectory);
  });

  afterEach(async () => {
    await rm(uploadDirectory, { recursive: true, force: true });
  });

  it('keeps a pdf exactly as it was uploaded', async () => {
    const stored = await diskStorage.storeDocument(
      PDF_BYTES,
      UploadSubdirectory.INVOICES,
    );

    expect(stored).toEqual({
      uuid: stored.uuid,
      path: `invoices/${stored.uuid}.pdf`,
      contentType: 'application/pdf',
      sizeInBytes: PDF_BYTES.length,
    });
    const written = await readFile(join(uploadDirectory, stored.path));
    expect(written.equals(PDF_BYTES)).toBe(true);
  });

  it('re-encodes a png so anything hidden after the image is dropped', async () => {
    const trailingPayload = Buffer.from('TRAILING-PAYLOAD');
    const upload = Buffer.concat([await imageBytes('png'), trailingPayload]);

    const stored = await diskStorage.storeDocument(
      upload,
      UploadSubdirectory.INVOICES,
    );

    expect(stored.contentType).toEqual('image/png');
    const written = await diskStorage.readFile(stored.path);
    expect(written.includes(trailingPayload)).toBe(false);
  });

  it.each([
    ['plain text', Buffer.from('hello there')],
    ['an empty file', Buffer.alloc(0)],
  ])('rejects %s', async (_kind, bytes) => {
    await expect(
      diskStorage.storeDocument(bytes, UploadSubdirectory.INVOICES),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a webp because invoices only take pdf, png and jpg', async () => {
    await expect(
      diskStorage.storeDocument(
        await imageBytes('webp'),
        UploadSubdirectory.INVOICES,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a file over 10 MB', async () => {
    const oversized = Buffer.concat([
      PDF_BYTES,
      Buffer.alloc(MAX_DOCUMENT_BYTES),
    ]);

    await expect(
      diskStorage.storeDocument(oversized, UploadSubdirectory.INVOICES),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('reads back and deletes a stored file', async () => {
    const stored = await diskStorage.storeDocument(
      PDF_BYTES,
      UploadSubdirectory.INVOICES,
    );

    expect((await diskStorage.readFile(stored.path)).equals(PDF_BYTES)).toBe(
      true,
    );
    await diskStorage.deleteFile(stored.path);
    await expect(diskStorage.readFile(stored.path)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('does not complain when deleting a file that is already gone', async () => {
    await expect(
      diskStorage.deleteFile('invoices/never-existed.pdf'),
    ).resolves.toBeUndefined();
  });

  it('refuses a path that points outside the upload directory', async () => {
    await expect(
      diskStorage.readFile('../../etc/passwd'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      diskStorage.deleteFile('../outside.pdf'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('storing private documents in S3', () => {
  let send: jest.Mock;
  let s3CloudStorage: S3CloudStorage;

  beforeEach(() => {
    send = jest.fn().mockResolvedValue({});
    s3CloudStorage = new S3CloudStorage(
      { send } as unknown as S3Client,
      new FileManager(),
    );
  });

  it('uploads a pdf into the requested folder with its content type', async () => {
    const stored = await s3CloudStorage.storeDocument(
      PDF_BYTES,
      UploadSubdirectory.INVOICES,
    );

    expect(stored.path).toEqual(`invoices/${stored.uuid}.pdf`);
    const [[command]] = send.mock.calls as [[PutObjectCommand]];
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input).toMatchObject({
      Bucket: UPLOADS_BUCKET,
      Key: stored.path,
      ContentType: 'application/pdf',
    });
  });

  it('does not upload a file it does not accept', async () => {
    await expect(
      s3CloudStorage.storeDocument(
        Buffer.from('not a document'),
        UploadSubdirectory.INVOICES,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(send).not.toHaveBeenCalled();
  });

  it('reads a file back from the bucket', async () => {
    send.mockResolvedValue({
      Body: { transformToByteArray: () => Promise.resolve(PDF_BYTES) },
    });

    const bytes = await s3CloudStorage.readFile('invoices/abc.pdf');

    expect(bytes.equals(PDF_BYTES)).toBe(true);
    const [[command]] = send.mock.calls as [[GetObjectCommand]];
    expect(command).toBeInstanceOf(GetObjectCommand);
    expect(command.input).toEqual({
      Bucket: UPLOADS_BUCKET,
      Key: 'invoices/abc.pdf',
    });
  });

  it('deletes a file from the bucket', async () => {
    await s3CloudStorage.deleteFile('invoices/abc.pdf');

    const [[command]] = send.mock.calls as [[DeleteObjectCommand]];
    expect(command).toBeInstanceOf(DeleteObjectCommand);
    expect(command.input).toEqual({
      Bucket: UPLOADS_BUCKET,
      Key: 'invoices/abc.pdf',
    });
  });
});
