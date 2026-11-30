/**
 * Admin data layer — barrel (backlog 21).
 * Domain modules live in `src/lib/admin/`; this file re-exports the full
 * public surface so existing imports keep working unchanged.
 */
export {
  ADMIN_LIST_PAGE_SIZE,
  ADMIN_PAGE_SIZE,
  adminCreateBook,
  adminDeleteBook,
  adminGetBook,
  adminGetBooks,
  adminUpdateBook,
} from './admin/books';
export { deleteR2Object, uploadR2File, uploadCoverVariants, hasCoverVariants } from './admin/storage';
export {
  adminCreateBookImage,
  adminDeleteBookImage,
  adminDeleteBookWithImages,
  adminGetBookImages,
  adminUpdateBookImage,
} from './admin/images';
export {
  adminCreateAttributeOption,
  adminCreateCategory,
  adminDeleteAttributeOption,
  adminDeleteCategory,
  adminGetAttributeOptions,
  adminGetCategories,
  adminPropagateRename,
  adminReassignBooks,
  adminReorderRows,
  adminUpdateAttributeOption,
  adminUpdateCategory,
  getAttributeOptionsForForm,
  getCategoriesForForm,
} from './admin/catalog';
export {
  adminGetDirectory,
  adminUpdateDirectoryBio,
  canonicalAuthorName,
  canonicalPublisherName,
  directoryKey,
  ensureAuthor,
  ensurePublisher,
  getAuthorsForForm,
  getPublishersForForm,
} from './admin/directories';
export {
  adminAdjustStock,
  adminBulkStockIn,
  adminGetStockMovements,
  adminUpdateAppSetting,
  getAppSetting,
} from './admin/stock';
export { adminGetOrderCounts, adminGetOrders, adminStats, adminUpdateOrderStatus } from './admin/orders';
export {
  WORK_GROUPS_PAGE_SIZE,
  adminCreateWork,
  adminDeleteWork,
  adminGetSuggestedWorkGroups,
  adminGetWorkEditions,
  adminGetWorks,
  adminLinkBooks,
  adminSuggestWorkGroups,
  adminUnlinkBook,
} from './admin/works';
