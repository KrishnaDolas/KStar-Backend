const mongoose = require('mongoose');

const Schema = mongoose.Schema;

const LogisticsMemberSchema = new mongoose.Schema({
    employmentId: { type: String, required: true, unique: true },
    fullName: { type: String, required: true },
    dob: { type: Date },
    officialEmail: { type: String, required: true, unique: true },
    password: { type: String },
    isLoginDisabled: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model('LogisticsMember', LogisticsMemberSchema);