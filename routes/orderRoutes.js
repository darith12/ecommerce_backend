const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const authMiddleware = require('../middleware/authMiddleware');


router.post('/', authMiddleware, async (req, res) => {
  try {
    const { products, totalAmount } = req.body;
    const userId = req.user._id || req.user.id;

    const order = new Order({
      userId,
      products,
      totalAmount,
      status: "Pending"
    });

    const savedOrder = await order.save();
    res.status(201).json(savedOrder);
  } catch (error) {
    console.error("CREATE ORDER ERROR:", error);
    res.status(500).json({ message: error.message });
  }
});

router.get('/my-orders', authMiddleware, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;

    const orders = await Order.find({ userId }).sort({ createdAt: -1 });

    res.status(200).json(orders);
  } catch (error) {
    console.error("MY ORDERS ERROR:", error);
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;