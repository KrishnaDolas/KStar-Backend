const mongoose = require('mongoose')


const TransactionDetailsSchema= new mongoose.Schema({
    customerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Customer", // Reference to the Customer model
            required: true,
        } ,
    transactionId:{type:String , unique:true},
    paymentScreenShot:{type:String },
    paymentStatus: {
        type: String,
        enum: ["pending", "success","failed"],
        default: "pending",
    },
    orderId: { type: mongoose.Schema.Types.ObjectId } // ✅ Ensure 'user' field exists
}, {timestamps:true});

module.exports=mongoose.model('TransactionDetails',TransactionDetailsSchema);