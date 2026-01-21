import React, { useEffect } from "react";
import {
    Box,
    Typography,
    Paper,
    Button,
    CircularProgress,
    Alert,
    Card,
    CardContent,
    Divider,
} from "@mui/material";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useLocation } from "react-router-dom";
import Navbar from "./Navbar";
import { showNotification } from "../Redux/slices/uiSlice";
import { setUser } from "../Redux/slices/authSlice";
import { createRazorpayOrder, verifyPayment } from "../Redux/features/payment/paymentThunks";
import { clearPaymentState } from "../Redux/slices/paymentSlice";

const Payment = () => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const location = useLocation();

    const { user } = useSelector((state) => state.auth);
    const { loading, error } = useSelector((state) => state.payment);

    // Get CV ID from query params
    const searchParams = new URLSearchParams(location.search);
    const cvId = searchParams.get("cvId") || "";

    useEffect(() => {
        if (user?.hasLifetimeAccess) {
            navigate("/");
        }

        // Clear payment state when component mounts/unmounts
        return () => {
            dispatch(clearPaymentState());
        };
    }, [user, navigate, dispatch]);

    // Load Razorpay Script
    useEffect(() => {
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.async = true;
        document.body.appendChild(script);

        return () => {
            if (document.body.contains(script)) {
                document.body.removeChild(script);
            }
        };
    }, []);

    const handlePayment = async () => {
        try {
            // 1. Create Razorpay Order on the backend via Thunk
            const action = await dispatch(createRazorpayOrder({
                amountCents: 100, // 100 paise = 1 INR
                currency: "INR",
                cvId: cvId || "lifetime_access",
                purpose: "Lifetime Access",
            }));

            if (createRazorpayOrder.rejected.match(action)) {
                return; // Error handled by extraReducers
            }
            const { orderId, amount, currency, keyId } = action.payload;

            // 2. Open Razorpay Checkout
            const options = {
                key: keyId,
                amount: amount,
                currency: currency,
                name: "CV Builder Pro",
                description: "Lifetime Access Fee",
                order_id: orderId,
                handler: async function (response) {
                    try {
                        dispatch(showNotification({
                            message: "Payment captured! Verifying with server...",
                            severity: "info"
                        }));

                        // 3. Verify payment on the backend
                        const verificationAction = await dispatch(verifyPayment({
                            razorpay_order_id: response.razorpay_order_id,
                            razorpay_payment_id: response.razorpay_payment_id,
                            razorpay_signature: response.razorpay_signature,
                        }));

                        if (verifyPayment.rejected.match(verificationAction)) {
                            dispatch(showNotification({
                                message: verificationAction.payload || "Verification failed. Please contact support.",
                                severity: "error"
                            }));
                            return;
                        }

                        dispatch(showNotification({
                            message: "Payment verified successfully!",
                            severity: "success"
                        }));

                        dispatch(setUser({ ...user, hasLifetimeAccess: true }));

                        setTimeout(() => {
                            navigate(cvId ? `/preview/${cvId}?download=true` : "/");
                        }, 2000);
                    } catch (err) {
                        console.error("Verification error:", err);
                        dispatch(showNotification({
                            message: "An error occurred during verification.",
                            severity: "error"
                        }));
                    }
                },
                prefill: {
                    name: user.username,
                    email: user.email,
                },
                theme: {
                    color: "#3169d0",
                },
                modal: {
                    ondismiss: function () {
                        dispatch(clearPaymentState());
                    }
                }
            };


            if (!window.Razorpay) {
                dispatch(showNotification({
                    message: "Razorpay SDK failed to load. Please check your internet connection.",
                    severity: "error"
                }));
                return;
            }

            const rzp = new window.Razorpay(options);
            rzp.open();
        } catch (err) {
            console.error("Payment error:", err);
        }
    };

    return (
        <>
            <Navbar />
            <Box className="min-h-screen bg-gray-100 py-12 px-4">
                <div className="max-w-md mx-auto">
                    <Paper className="p-8 shadow-lg rounded-xl">
                        <Typography variant="h4" align="center" className="font-bold mb-2">
                            Upgrade Your Experience
                        </Typography>
                        <Typography variant="body1" align="center" color="textSecondary" className="mb-8">
                            Unlock unlimited downloads and sharing for a lifetime.
                        </Typography>

                        <Card variant="outlined" className="mb-8 border-primary border-2">
                            <CardContent className="p-6">
                                <div className="flex justify-between items-center mb-4">
                                    <div>
                                        <Typography variant="h6" className="font-bold">
                                            Lifetime Access
                                        </Typography>
                                        <Typography variant="body2" color="textSecondary">
                                            One-time payment
                                        </Typography>
                                    </div>
                                    <Typography variant="h4" className="font-bold text-primary">
                                        ₹1
                                    </Typography>
                                </div>
                                <Divider className="mb-4" />
                                <ul className="text-sm space-y-2">
                                    <li className="flex items-center">
                                        <span className="mr-2 text-green-500">✓</span> Unlimited PDF downloads
                                    </li>
                                    <li className="flex items-center">
                                        <span className="mr-2 text-green-500">✓</span> Professional sharing links
                                    </li>
                                    <li className="flex items-center">
                                        <span className="mr-2 text-green-500">✓</span> All current and future layouts
                                    </li>
                                    <li className="flex items-center">
                                        <span className="mr-2 text-green-500">✓</span> No expiry, ever
                                    </li>
                                </ul>
                            </CardContent>
                        </Card>

                        {error && (
                            <Alert severity="error" className="mb-4">
                                {error}
                            </Alert>
                        )}

                        <Button
                            variant="contained"
                            fullWidth
                            size="large"
                            disabled={loading}
                            onClick={handlePayment}
                            startIcon={loading && <CircularProgress size={20} color="inherit" />}
                        >
                            {loading ? "Processing..." : "Pay 1 INR for Lifetime Access"}
                        </Button>

                        <Typography variant="caption" color="textSecondary" align="center" className="block mt-4">
                            Secure payment powered by Razorpay. One-time payment, no hidden fees.
                        </Typography>
                    </Paper>

                    <Button
                        fullWidth
                        className="mt-6 font-medium"
                        onClick={() => navigate(-1)}
                    >
                        Go Back
                    </Button>
                </div>
            </Box>
        </>
    );
};

export default Payment;
