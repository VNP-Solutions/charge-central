const userService = require('../services/userService');

async function createUser(req, res, next) {
    try {
        const { email, first_name, last_name, password, role } = req.body || {};

        if (!email || !first_name || !last_name || !password) {
            return res.status(400).json({
                error: 'email, first_name, last_name and password are required',
            });
        }

        if (password.length < 8) {
            return res.status(400).json({ error: 'Password must be at least 8 characters' });
        }

        const user = await userService.createUser({ email, first_name, last_name, password, role });
        return res.status(201).json(user);
    } catch (err) {
        return next(err);
    }
}

async function listUsers(req, res, next) {
    try {
        const { q, status, sort, limit, skip } = req.query;
        const result = await userService.listUsers({
            q,
            status,
            sort,
            limit: limit ? Number(limit) : undefined,
            skip: skip ? Number(skip) : undefined,
        });
        return res.json(result);
    } catch (err) {
        return next(err);
    }
}

async function getUser(req, res, next) {
    try {
        const { id } = req.params;
        // Users can view themselves; admins can view anyone.
        const canViewOthers = req.userRole === 'admin';
        if (req.userId !== id && !canViewOthers) {
            return res.status(403).json({ error: 'Forbidden' });
        }
        const user = await userService.getUserById(id);
        return res.json(user);
    } catch (err) {
        return next(err);
    }
}

async function listAssignable(req, res, next) {
    try {
        const users = await userService.listAssignable();
        return res.json({ items: users });
    } catch (err) {
        return next(err);
    }
}

async function updateRole(req, res, next) {
    try {
        const { id } = req.params;
        const { role } = req.body || {};
        const user = await userService.updateUserRole({ userId: id, role });
        return res.json(user);
    } catch (err) {
        return next(err);
    }
}

async function updateUser(req, res, next) {
    try {
        const { id } = req.params;
        const { first_name, last_name } = req.body || {};
        const user = await userService.updateUserName({ userId: id, first_name, last_name });
        return res.json(user);
    } catch (err) {
        return next(err);
    }
}

async function inviteUser(req, res, next) {
    try {
        const { email, first_name, last_name } = req.body || {};
        if (!email || !first_name || !last_name) {
            return res.status(400).json({
                error: 'email, first_name and last_name are required',
            });
        }
        const user = await userService.inviteUser({
            email,
            first_name,
            last_name,
            role: (req.body || {}).role,
            invited_by_id: req.userId,
        });
        return res.status(201).json(user);
    } catch (err) {
        return next(err);
    }
}

async function previewInvite(req, res, next) {
    try {
        const { token } = req.query;
        const result = await userService.previewInvite({ token });
        return res.json(result);
    } catch (err) {
        return next(err);
    }
}

async function acceptInvite(req, res, next) {
    try {
        const { token, password } = req.body || {};
        const result = await userService.acceptInvite({ token, password });
        return res.json(result);
    } catch (err) {
        return next(err);
    }
}

async function revokeUser(req, res, next) {
    try {
        const { id } = req.params;
        const user = await userService.revokeUser({
            userId: id,
            actorId: req.userId,
        });
        return res.json(user);
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    createUser,
    listUsers,
    getUser,
    listAssignable,
    updateRole,
    updateUser,
    inviteUser,
    previewInvite,
    acceptInvite,
    revokeUser,
};