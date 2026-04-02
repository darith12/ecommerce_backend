const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema(
{
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  products: [
    {
      productId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product'
      },
      name: String,
      quantity: Number,
      price: Number
    }
  ],

  totalAmount: {
    type: Number,
    required: true
  },

  status: {
    type: String,
    enum: ["Pending", "Paid", "Cancelled"],
    default: "Pending"
  },

  
  abaTranId: {
    type: String,
    default: ""
  }

},
{ timestamps: true }
);

module.exports = mongoose.model('Order', orderSchema);