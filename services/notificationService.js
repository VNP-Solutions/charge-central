const Notification = require('../models/Notification');

function actorName(actor) {
    if (!actor) return 'System';
    return `${actor.first_name || ''} ${actor.last_name || ''}`.trim() || actor.email || 'User';
}

/**
 * Collect the assignments an update produced, grouped per new assignee, so a
 * bulk assign of 300 transactions is one notification ("300 transactions
 * assigned"), not 300.
 *
 * Usage: const g = assignmentGroup(actor); g.add(docBefore, set); await g.flush();
 */
function assignmentGroup(actor) {
    const byUser = new Map();
    const actorId = actor ? String(actor.id || actor._id || '') : '';
    return {
        add(doc, set) {
            if (!set || !('assigned_to' in set) || !set.assigned_to) return;
            const to = String(set.assigned_to);
            if (doc.assigned_to && String(doc.assigned_to) === to) return; // no change
            if (actorId && to === actorId) return; // self-assignment
            const g = byUser.get(to);
            if (g) { g.count += 1; return; }
            byUser.set(to, {
                user: set.assigned_to,
                type: 'assignment',
                record: doc._id,
                reservation_id: doc.reservation_id || '',
                hotel_name: doc.property_name || '',
                by_name: actorName(actor),
                count: 1,
            });
        },
        async flush() {
            return createMany(Array.from(byUser.values()));
        },
    };
}

// Never throws — a notification failure must not roll back the update itself.
async function createMany(notifs) {
    const clean = (notifs || []).filter(Boolean);
    if (!clean.length) return 0;
    try {
        const res = await Notification.insertMany(clean, { ordered: false });
        return res.length;
    } catch (e) {
        console.error('Failed to create notifications:', e.message);
        return 0;
    }
}

async function listForUser(userId, { limit = 50 } = {}) {
    const [items, unread, unseen] = await Promise.all([
        Notification.find({ user: userId }).sort({ created_at: -1 }).limit(limit).lean(),
        Notification.countDocuments({ user: userId, read: false }),
        Notification.countDocuments({ user: userId, seen: false }),
    ]);
    return { items, unread, unseen };
}

async function markSeen(userId) {
    const res = await Notification.updateMany({ user: userId, seen: false }, { $set: { seen: true } });
    return res.modifiedCount || 0;
}

async function markRead(userId, id) {
    const filter = { user: userId, read: false };
    if (id) filter._id = id;
    const res = await Notification.updateMany(filter, { $set: { read: true, seen: true } });
    return res.modifiedCount || 0;
}

module.exports = { assignmentGroup, createMany, listForUser, markSeen, markRead };
