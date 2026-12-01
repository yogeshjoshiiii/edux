import { describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { UpgradeService } from './upgrade.service.js';

function createService() {
  const prisma = {
    student: {
      findMany: vi.fn().mockResolvedValue([
        {
          studentNumber: 'ST-001',
          firstName: 'Asha',
          lastName: 'Rai',
          gradeLevel: 'Grade 8',
          dateOfBirth: new Date('2012-04-03T00:00:00.000Z'),
          address: null,
          guardianName: null,
          guardianEmail: null,
          guardianPhone: null,
        },
      ]),
    },
  };
  return new UpgradeService(prisma as never);
}

describe('UpgradeService', () => {
  it('creates a genuine filtered XLSX workbook', async () => {
    const service = createService();
    const workbookBuffer = await service.exportStudentsXlsx('school-1', {
      id: 'membership-1',
      userId: 'user-1',
      role: 'OWNER',
      permissions: ['*'],
    });
    expect(workbookBuffer.subarray(0, 2).toString()).toBe('PK');

    const workbook = XLSX.read(workbookBuffer, { type: 'buffer' });
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      workbook.Sheets.Students,
    );
    expect(rows[0]?.['Student ID']).toBe('ST-001');
  });

  it('rejects unsupported import modules', async () => {
    const service = createService();
    await expect(
      service.previewImport(
        'school-1',
        'membership-1',
        'EXPENSES',
        {
          originalname: 'expenses.csv',
          buffer: Buffer.from('Name,Amount\nBooks,100'),
        } as Express.Multer.File,
      ),
    ).rejects.toThrow('not available');
  });
});
