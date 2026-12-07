const mongoose = require('mongoose');

// The outcome of one transaction inside a run.
const resultSchema = new mongoose.Schema(
    {
        record: { type: mongoose.Schema.Types.ObjectId, ref: 'ChargeRecord', required: true },
        outcome: { type: String, enum: ['Success', 'Failed', 'skipped'], required: true },
        processor: String,
        amount: Number,
        currency: String,
        at: { type: Date, default: Date.now },
    },
    { _id: false }
);

// A member's guided "charge individually" session. The ordered snapshot of
// transactions and the position are saved on every step, so a run survives a
// closed tab, a sign-out or another device and resumes where it stopped.
const chargeRunSchema = new mongoose.Schema(
    {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        status: { type: String, enum: ['active', 'completed', 'abandoned'], default: 'active', index: true },
        scope_label: String,
        records: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ChargeRecord' }],
        position: { type: Number, default: 0 },
        results: { type: [resultSchema], default: [] },
        last_processor: String,
        // Milestones already celebrated (25 / 50 / 75 / 100) — never shown twice.
        milestones: { type: [Number], default: [] },
        best_streak: { type: Number, default: 0 },
        started_at: { type: Date, default: Date.now },
        completed_at: Date,
        // Active time only: the clock pauses while nobody is working the run.
        active_ms: { type: Number, default: 0 },
        last_activity_at: { type: Date, default: Date.now },
    },
    { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

module.exports = mongoose.model('ChargeRun', chargeRunSchema);
