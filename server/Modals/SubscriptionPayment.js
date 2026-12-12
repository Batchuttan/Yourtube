import mongoose from "mongoose";

const SubscriptionPaymentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
      index: true,
    },
    paymentId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    orderId: {
      type: String,
      required: true,
      index: true,
    },
    signature: {
      type: String,
    },
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    plan: {
      type: String,
      enum: ["Free", "Bronze", "Silver", "Gold"],
      required: true,
    },
    billingCycle: {
      type: String,
      enum: ["monthly", "quarterly", "yearly"],
      default: "monthly",
    },
    amount: {
      type: Number,
      required: true,
    },
    currency: {
      type: String,
      default: "INR",
    },
    paymentStatus: {
      type: String,
      enum: ["completed", "failed", "cancelled", "pending"],
      default: "completed",
    },
    startDate: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    autoRenew: {
      type: Boolean,
      default: true,
    },
    isAutoRenewal: {
      type: Boolean,
      default: false,
    },
    customerEmail: {
      type: String,
    },
    customerName: {
      type: String,
    },
    emailDeliveryStatus: {
      type: String,
      enum: ["sent", "failed", "skipped", "pending"],
      default: "pending",
    },
    emailDeliveryError: {
      type: String,
      default: "",
    },
    invoiceDetails: {
      items: [
        {
          name: String,
          description: String,
          amount: Number,
        },
      ],
      taxAmount: Number,
      subtotal: Number,
      total: Number,
      paymentMethod: {
        type: String,
        default: "Razorpay Test Gateway",
      },
      supportContact: {
        type: String,
        default: "support@yourtube.com",
      },
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model("subscriptionpayments", SubscriptionPaymentSchema);

