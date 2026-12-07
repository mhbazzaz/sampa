import { FileTypes } from '../enums';

export const FILE_TYPE_PATHS: Partial<Record<FileTypes, string>> = {
  [FileTypes.TESTCASE_CONTENT]: 'files/test-case/content/attachments',
  [FileTypes.TESTCASE_ITEM_TEMPLATE]: 'files/test-case/item/template',
};
