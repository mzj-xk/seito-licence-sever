import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BusinessException } from '../../common/http/business.exception.js';
import { UploadsController } from './uploads.controller.js';

function pngFile(): Express.Multer.File {
  return {
    fieldname: 'file',
    originalname: 'signature.png',
    encoding: '7bit',
    mimetype: 'image/png',
    size: 3,
    buffer: Buffer.from([0x89, 0x50, 0x4e]),
    stream: undefined as never,
    destination: '',
    filename: '',
    path: '',
  };
}

describe('UploadsController', () => {
  let dir: string;
  let controller: UploadsController;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'seito-uploads-'));
    const config = {
      get: (name: string) => (name === 'UPLOAD_DIR' ? dir : undefined),
    };
    controller = new UploadsController(config as unknown as ConfigService);
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('保存 PNG 并返回 /uploads/<uuid>.png', async () => {
    const result = await controller.upload(pngFile(), {
      staffId: '0001018',
    } as never);

    expect(result.url).toMatch(/^\/uploads\/[0-9a-f-]{36}\.png$/);
    expect(result.size).toBe(3);
    expect(result.mimeType).toBe('image/png');

    const name = result.url.replace('/uploads/', '');
    await expect(readFile(join(dir, name))).resolves.toEqual(
      Buffer.from([0x89, 0x50, 0x4e]),
    );
  });

  it('没有文件时返回 400 + 400100', async () => {
    await expect(
      controller.upload(undefined, { staffId: '0001018' } as never),
    ).rejects.toMatchObject({
      code: 400100,
    });
  });

  it('不支持的类型返回 415 + 415100', async () => {
    const file = { ...pngFile(), mimetype: 'application/pdf' };

    await expect(controller.upload(file)).rejects.toBeInstanceOf(
      BusinessException,
    );
    await expect(controller.upload(file)).rejects.toMatchObject({
      code: 415100,
    });
  });
});
