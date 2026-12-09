import express from 'express';
import { authenticateToken, authorizeRoles } from '../middleware/auth.js';
import { validIds } from '../middleware/validIds.js';
import { checkPermission, checkAnyPermission } from '../middleware/permissions.js';
import {
  getWaiting, listTrips, getTrip, postTrip, postCancelTrip, putTripDetails, postDelivered, postPickedUp,
  getStorePending, postStoreHandover, getProductionPending, postProductionHandover,
  listVehicles, postVehicle, putVehicle,
  postVendorReady, postCollected, postShort, getStoreReceive, postStoreReceive, postStoreShort, getAtStore, postHandToProduction,
  getStoreReceived, postBringBack, postCollectLater, postPoLineLater, getPartlyBack, postStoreNotComing,
} from '../controllers/dispatchTripController.js';

// /api/dispatch-trips — outsource-v2 slice 6 (2026-10-20). Three departments
// use this router, so each route carries its own guard (no router.use guard):
//   Dispatch   — dispatches › vendorPickups (view / add / edit)
//   Store      — Store Head / Store Employee (same as the inventory transfers)
//   Production — production › orders (same as Process Execution's actions)
const router = express.Router();
router.use(authenticateToken);

const pickupsView = checkPermission('dispatches', 'vendorPickups', 'view');
const pickupsAdd = checkPermission('dispatches', 'vendorPickups', 'add');
const pickupsEdit = checkPermission('dispatches', 'vendorPickups', 'edit');
// Security row 11 T5 (7 Dec 2026): Store's role AND a Store tick of the two pages that use these steps (Outsource
// Receive, Material Transfers): view for the lists, add for the actions. A view-only Store login can't act any more.
const storeRole = authorizeRoles('Store Head', 'Store Employee');
const storePages = [['Store', 'outsourceReceive'], ['Store', 'materialTransfers']];
const storeView = [storeRole, checkAnyPermission(storePages, 'view')];
const storeOnly = [storeRole, checkAnyPermission(storePages, 'add')];
const ordersView = checkPermission('production', 'orders', 'view');
const ordersEdit = checkPermission('production', 'orders', 'edit');

// Fixed paths first (before /:id).
router.get('/waiting', pickupsView, getWaiting);
router.get('/vehicles', pickupsView, listVehicles);
router.post('/vehicles', pickupsEdit, postVehicle);
router.put('/vehicles/:vehicleId', pickupsEdit, validIds, putVehicle);
router.get('/store/pending', storeView, getStorePending);
router.get('/store/receive', storeView, getStoreReceive);
router.get('/store/received', storeView, getStoreReceived);
router.get('/store/at-store', storeView, getAtStore);
router.get('/store/partly-back', storeView, getPartlyBack); // pieces back in part (2026-10-26)
router.post('/store/not-coming', storeOnly, postStoreNotComing);
router.post('/store/hand-to-production', storeOnly, postHandToProduction);
router.post('/vendor-ready', pickupsEdit, postVendorReady);
router.get('/production/orders/:orderId', ordersView, validIds, getProductionPending);

router.get('/', pickupsView, listTrips);
router.post('/', pickupsAdd, postTrip);
router.get('/:id', pickupsView, validIds, getTrip);
router.post('/:id/cancel', pickupsEdit, validIds, postCancelTrip);
router.put('/:id', pickupsEdit, validIds, putTripDetails);               // change vehicle / driver / date (2026-10-24)
router.post('/:id/jobs/:jobId/delivered', pickupsEdit, validIds, postDelivered);
router.post('/:id/jobs/:jobId/picked-up', pickupsEdit, validIds, postPickedUp);
router.post('/:id/jobs/:jobId/store-handover', storeOnly, validIds, postStoreHandover);
router.post('/:id/jobs/:jobId/production-handover', ordersEdit, validIds, postProductionHandover);
router.post('/:id/jobs/:jobId/collected', pickupsEdit, validIds, postCollected);
router.post('/:id/jobs/:jobId/short', pickupsEdit, validIds, postShort);
router.post('/:id/jobs/:jobId/bring-back', pickupsEdit, validIds, postBringBack);       // the vehicle waits (2026-10-21)
router.post('/:id/jobs/:jobId/collect-later', pickupsEdit, validIds, postCollectLater); // vendor not ready
router.post('/:id/jobs/:jobId/po-line-later', pickupsEdit, validIds, postPoLineLater); // one PO line not ready (2026-10-26)
router.post('/:id/jobs/:jobId/store-receive', storeOnly, validIds, postStoreReceive);
router.post('/:id/jobs/:jobId/store-short', storeOnly, validIds, postStoreShort);

export default router;
