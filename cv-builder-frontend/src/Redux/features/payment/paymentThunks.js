import { createAsyncThunk } from "@reduxjs/toolkit";
import axiosInstance from "../../../services/axiosInstance";

/**
 * Create a Razorpay Order
 */
export const createRazorpayOrder = createAsyncThunk(
    "payment/createOrder",
    async (paymentData, { rejectWithValue }) => {
        try {
            const response = await axiosInstance.post("/payments/create-intent", paymentData);
            return response.data.data;
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.error?.message || error.response?.data?.message || "Failed to initiate payment"
            );
        }
    }
);

/**
 * Verify a Razorpay Payment
 */
export const verifyPayment = createAsyncThunk(
    "payment/verify",
    async (verificationData, { rejectWithValue }) => {
        try {
            const response = await axiosInstance.post("/payments/verify", verificationData);
            return response.data.data;
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.error?.message || error.response?.data?.message || "Payment verification failed"
            );
        }
    }
);
