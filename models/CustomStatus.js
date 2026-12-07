const mongoose = require('mongoose');

// A status added from Settings on top of the built-in workflow statuses.
//   variant     — pill colour (same palette as the built-ins).
//   destination — where cases with this status live: the active lists (Transactions / Chargebook),
//                 History, or Declined.
const customStatusSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, unique: true, trim: true },
        variant: {
            type: String,
            enum: ['neutral', 'info', 'accent', 'warning', 'danger', 'success'],
            default: 'neutral',
        },
        destination: {
            type: String,
            // 'history' is the old name for 'success', still accepted.
            enum: ['active', 'success', 'declined', 'history'],
            default: 'active',
        },
        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    },
    { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

module.exports = mongoose.model('CustomStatus', customStatusSchema);
