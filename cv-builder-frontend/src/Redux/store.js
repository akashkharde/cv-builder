import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import cvReducer from './slices/cvSlice';
import templateReducer from './slices/templateSlice';
import uiReducer from './slices/uiSlice';
import paymentReducer from './slices/paymentSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    cv: cvReducer,
    template: templateReducer,
    ui: uiReducer,
    payment: paymentReducer,
  },
  devTools: process.env.NODE_ENV !== 'production',
});
