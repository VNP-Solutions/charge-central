const mongoose = require('mongoose');

// A per-user notification. Types:
//   assignment — transactions were assigned to this user. One notification per
//                assignment action: `count` says how many, the first one's
//                reservation / property are kept for the preview line.
//   read  — the user has acknowledged it in the panel (drives the bell badge).
//   seen  — the user has been shown the first-load popout (gates that popout).
const notificationSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            index: true,
        },
        type: { type: String, default: 'assignment' },
        record: { type: mongoose.Schema.Types.ObjectId, ref: 'ChargeRecord' },
        count: { type: Number, default: 1 },
        reservation_id: String,
        hotel_name: String,
        by_name: String,
        note: String,
        read: { type: Boolean, default: false, index: true },
        seen: { type: Boolean, default: false, index: true },
    },
    { timestamps: { createdAt: 'created_at', updatedAt: false } }
);

module.exports = mongoose.model('Notification', notificationSchema);
