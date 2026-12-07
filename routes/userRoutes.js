const express = require('express');
const userController = require('../controllers/userController');
const { requireAuth, requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

// Public — used by the /accept-invite page (no token needed since the
// invite token itself is the credential).
router.get('/invite/preview', userController.previewInvite);
router.post('/accept-invite', userController.acceptInvite);

// Any authenticated user needs the assignable list (for the assignee picker).
router.get('/assignable', requireAuth, userController.listAssignable);

// User management — admins only.
router.post('/', requireAuth, requireRole('admin'), userController.createUser);
router.get('/', requireAuth, requireRole('admin'), userController.listUsers);
router.post('/invite', requireAuth, requireRole('admin'), userController.inviteUser);
router.patch('/:id/role', requireAuth, requireRole('admin'), userController.updateRole);
router.patch('/:id', requireAuth, requireRole('admin'), userController.updateUser);
router.get('/:id', requireAuth, userController.getUser);

// Revoking access.
router.delete('/:id', requireAuth, requireRole('admin'), userController.revokeUser);

module.exports = router;
