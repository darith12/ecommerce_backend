const express = require("express");
const axios = require("axios");
const crypto = require("crypto");
const FormData = require("form-data");
const Order = require("../models/Order");

const router = express.Router();


const ABA_PAYWAY_API_URL =
  "https://checkout-sandbox.payway.com.kh/api/payment-gateway/v1/payments/purchase";

const ABA_CHECK_STATUS_URL =
  "https://checkout-sandbox.payway.com.kh/api/payment-gateway/v1/payments/check-transaction";

const ABA_MERCHANT_ID = process.env.ABA_MERCHANT_ID;
const ABA_API_KEY = process.env.ABA_API_KEY;


function paywayReqTime() {
  return Math.floor(Date.now() / 1000).toString();
}

function getAbaHash(
  reqTime,
  tranId,
  amount,
  firstname,
  lastname,
  email,
  phone,
  returnParams = ""
) {
  const dataToHash =
    reqTime +
    ABA_MERCHANT_ID +
    tranId +
    amount +
    firstname +
    lastname +
    email +
    phone +
    returnParams;

  return crypto
    .createHmac("sha512", ABA_API_KEY)
    .update(dataToHash)
    .digest("base64");
}


router.post("/create-aba-transaction", async (req, res) => {
  try {
    const {
      amount,
      orderId,
      firstname = "Customer",
      lastname = "Checkout",
      email = "test@example.com",
      phone = "012345678",
    } = req.body;

    const usdAmount = parseFloat(amount);

    if (isNaN(usdAmount) || usdAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid amount is required",
      });
    }

    const exchangeRate = 4000; 
    const khrAmount = Math.round(usdAmount * exchangeRate).toString();

    const req_time = paywayReqTime();
    const tran_id = `${paywayReqTime()}${Math.floor(Math.random() * 1000)}`;
    const return_params = "";

    const hash = getAbaHash(
      req_time,
      tran_id,
      khrAmount,
      firstname,
      lastname,
      email,
      phone,
      return_params
    );

    if (orderId) {
      await Order.findByIdAndUpdate(orderId, {
        abaTranId: tran_id,
      });
    }

    const formData = new FormData();
    formData.append("req_time", req_time);
    formData.append("merchant_id", ABA_MERCHANT_ID);
    formData.append("tran_id", tran_id);
    formData.append("amount", khrAmount);
    formData.append("firstname", firstname);
    formData.append("lastname", lastname);
    formData.append("email", email);
    formData.append("phone", phone);
    formData.append("return_params", return_params);
    formData.append("hash", hash);

    const response = await axios.post(ABA_PAYWAY_API_URL, formData, {
      headers: formData.getHeaders(),
    });

    console.log("ABA RAW RESPONSE:", JSON.stringify(response.data, null, 2));

    if (response.data?.status?.code === "00") {
      const qr =
        response.data.qr_string ??
        response.data.qrString ??
        response.data.qr ??
        response.data.data?.qr_string ??
        response.data.data?.qrString ??
        response.data.data?.qr ??
        response.data.payload?.qr_string ??
        response.data.payload?.qr ??
        response.data.khr_qr ??
        response.data.khqr ??
        response.data.qr_image ??
        "";

      const deepLink =
        response.data.abapay_deeplink ??
        response.data.data?.abapay_deeplink ??
        "";

      if (!qr) {
        return res.status(502).json({
          success: false,
          message: "PayWay returned success but no qr_string field",
          tran_id,
          payload: response.data,
        });
      }

      return res.json({
        success: true,
        tran_id,
        qr_string: qr,
        abapay_deeplink: deepLink,
      });
    }

    return res.status(400).json({
      success: false,
      details: response.data,
    });
  } catch (error) {
    console.error("ABA ERROR:", error.response?.data || error.message);
    return res.status(500).json({
      success: false,
      message: "Payment generation failed",
      error: error.response?.data || error.message,
    });
  }
});


router.post("/check-status", async (req, res) => {
  try {
    const { tran_id } = req.body;

    if (!tran_id) {
      return res.status(400).json({
        success: false,
        message: "tran_id is required",
      });
    }

    const req_time = paywayReqTime();
    const dataToHash = req_time + ABA_MERCHANT_ID + tran_id;

    const hash = crypto
      .createHmac("sha512", ABA_API_KEY)
      .update(dataToHash)
      .digest("base64");

    const formData = new FormData();
    formData.append("req_time", req_time);
    formData.append("merchant_id", ABA_MERCHANT_ID);
    formData.append("tran_id", tran_id);
    formData.append("hash", hash);

    const response = await axios.post(ABA_CHECK_STATUS_URL, formData, {
      headers: formData.getHeaders(),
    });

    console.log("ABA CHECK RESPONSE:", JSON.stringify(response.data, null, 2));

   const rawStatus = response.data?.status;
const paywayCode = rawStatus?.toString() || "";
const description = response.data?.description?.toString().toLowerCase() || "";
const paymentStatus =
  response.data?.payment_status?.toString().toLowerCase() || "";

const isPaid =
  paywayCode === "0" ||
  paywayCode === "00" ||
  description.includes("approved") ||
  description.includes("success") ||
  paymentStatus.includes("approved") ||
  paymentStatus.includes("paid");

if (isPaid) {
  await Order.findOneAndUpdate(
    { abaTranId: tran_id },
    { status: "Paid" }
  );
}
    return res.json(response.data);
  } catch (error) {
    console.error("CHECK STATUS ERROR:", error.response?.data || error.message);
    return res.status(500).json({
      success: false,
      message: "Status check failed",
      error: error.response?.data || error.message,
    });
  }
});

module.exports = router;