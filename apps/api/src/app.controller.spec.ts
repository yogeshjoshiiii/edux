import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller.js';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('health', () => {
    it('should return service status and a valid timestamp', () => {
      const result = appController.getHealth();

      expect(result).toMatchObject({ status: 'ok', service: 'edux-api' });
      expect(Number.isNaN(Date.parse(result.timestamp))).toBe(false);
    });
  });
});
