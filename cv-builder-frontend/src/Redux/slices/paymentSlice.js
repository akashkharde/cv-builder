import { createSlice } from "@reduxjs/toolkit";
import { createRazorpayOrder } from "../features/payment/paymentThunks";

const initialState = {
    loading: false,
    error: null,
    currentOrder: null,
};

const paymentSlice = createSlice({
    name: "payment",
    initialState,
    reducers: {
        clearPaymentState: (state) => {
            state.loading = false;
            state.error = null;
            state.currentOrder = null;
        },
    },
    extraReducers: (builder) => {
        builder
            // Create Razorpay Order
            .addCase(createRazorpayOrder.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(createRazorpayOrder.fulfilled, (state, action) => {
                state.loading = false;
                state.currentOrder = action.payload;
            })
            .addCase(createRazorpayOrder.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            });
    },
});

export const { clearPaymentState } = paymentSlice.actions;
export default paymentSlice.reducer;
