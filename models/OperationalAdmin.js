const mongoose = require('mongoose')


const OperationalAdminSchema = new mongoose.Schema({
    employmentId: { type: String, required: true, unique: true },
    fullName: { type: String, required: true },
    dob: { type: Date },
    officialEmail: { type: String, required: true, unique: true },
    password: { type: String },
    isLoginDisabled: { type: Boolean, default: false },
}, { timestamps: true });


module.exports=mongoose.model("OperationalAdmin",OperationalAdminSchema);