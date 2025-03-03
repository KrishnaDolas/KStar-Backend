const mongoose = require('mongoose')


const OperaationalMemberSchema = new mongoose.Schema({
    employmentId: { type: String, required: true, unique: true },
    fullName: { type: String, required: true },
    dob: { type: Date },
    officialEmail: { type: String, required: true, unique: true },
    mobileNo: { type: String },
    password: { type: String },
    isLoginDisabled: { type: Boolean, default: false },
}, { timestamps: true });


module.exports=mongoose.model("OperaationalMember",OperaationalMemberSchema);