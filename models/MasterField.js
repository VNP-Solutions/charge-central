const mongoose = require('mongoose');

// A column an admin added to the master template from Settings. Appended to
// the template, the upload parser, exports, filters and the tables.
const masterFieldSchema = new mongoose.Schema(
    {
        label: { type: String, required: true, trim: true },   // display name
        header: { type: String, required: true, trim: true },  // column header in the template
        field: { type: String, required: true, unique: true }, // storage key, e.g. "loyalty_tier"
        type: { type: String, required: true, default: 'text' },
        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    },
    { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

module.exports = mongoose.model('MasterField', masterFieldSchema);
